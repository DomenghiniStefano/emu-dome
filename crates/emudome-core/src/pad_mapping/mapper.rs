//! What the controller thread drives: the capture of one pad, the saved mappings given to the
//! system at start and after a save or a delete, and the list of pads with no mapping.
//!
//! The thread owns the platform's `PadSource` (SDL is used from the thread that started it), so
//! [`Mapper`] reaches it through [`RawPads`]; nothing here knows SDL. Every change worth telling
//! the interface is a [`Notice`], left in an outbox the thread empties ([`Mapper::take_notices`])
//! and sends as events.

use std::mem;

use super::store::{Store, StoreError};
use super::{
    Capture, EndReason, Feed, MappingDevice, MappingEnded, MappingProgress, MappingStep,
    MappingsOverview, RawSample, SavedMapping, UnmappedPad,
};
use crate::{ErrorCode, IoCause};

/// A controller opened for its raw inputs.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RawDevice {
    pub id: u32,
    pub guid: String,
    pub name: Option<String>,
}

/// The controllers' raw inputs and the system's mappings, as the setup needs them. The app
/// implements it over `emudome_platform::pads::PadSource`; the tests over a fake.
pub trait RawPads {
    /// Starts reading the raw inputs of the controller `id`; `None` when it is not connected.
    fn open(&mut self, id: u32) -> Option<RawDevice>;
    /// The raw inputs now; `None` when the controller is gone (or was not opened).
    fn read(&mut self, id: u32) -> Option<RawSample>;
    fn close(&mut self, id: u32);
    /// The platform word a mapping line ends with (`Windows`).
    fn platform(&self) -> String;
    /// Gives the system a mapping line; `Err` with its reason (for the log) when it refuses.
    fn add_mapping(&mut self, line: &str) -> Result<(), String>;
    /// Drops every mapping added so far and gives `lines` instead.
    fn reset_mappings(&mut self, lines: &[String]) -> Result<(), String>;
}

/// Something the interface is told, as an event.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Notice {
    /// `pads://mapping-progress`
    Progress(MappingProgress),
    /// `pads://mapping-ended`
    Ended(MappingEnded),
    /// `pads://mapping-unmapped`: the controllers with no mapping, now.
    Unmapped(Vec<UnmappedPad>),
    /// `pads://mapping-saved`: the saved mappings, now.
    Saved(Vec<SavedMapping>),
}

struct Active {
    device: RawDevice,
    capture: Capture,
}

impl Active {
    fn progress(&self) -> MappingProgress {
        self.capture.progress(MappingDevice {
            id: self.device.id,
            guid: self.device.guid.clone(),
            name: self.device.name.clone(),
        })
    }
}

/// The setup, on the controller thread.
pub struct Mapper {
    store: Store,
    active: Option<Active>,
    unmapped: Vec<UnmappedPad>,
    outbox: Vec<Notice>,
}

impl Mapper {
    pub fn new(store: Store) -> Self {
        Mapper {
            store,
            active: None,
            unmapped: Vec::new(),
            outbox: Vec::new(),
        }
    }

    /// A setup is running: the controllers neither play nor navigate meanwhile.
    pub fn is_capturing(&self) -> bool {
        self.active.is_some()
    }

    /// What was left to tell the interface since the last call.
    pub fn take_notices(&mut self) -> Vec<Notice> {
        mem::take(&mut self.outbox)
    }

    /// Gives the system every saved mapping: at start, before the controllers are read. A file
    /// that does not read gives nothing (left as it is, the code for the interface); a line the
    /// system refuses is logged and skipped. How many lines were given.
    pub fn apply_saved(&mut self, pads: &mut dyn RawPads) -> Result<usize, ErrorCode> {
        let saved = self.saved()?;
        let mut given = 0;
        for mapping in &saved {
            match pads.add_mapping(&mapping.line) {
                Ok(()) => given += 1,
                Err(e) => log::warn!(
                    "saved mapping of {} ({}) refused: {e}",
                    mapping.name,
                    mapping.guid
                ),
            }
        }
        Ok(given)
    }

    /// The saved mappings; `padMappingsReadFailed` when the file is there but unreadable.
    pub fn saved(&self) -> Result<Vec<SavedMapping>, ErrorCode> {
        self.store.read().map_err(|e| {
            log::warn!("padMappingsReadFailed {}: {e}", self.store.path().display());
            ErrorCode::PadMappingsReadFailed {
                cause: IoCause::of(&e),
            }
        })
    }

    /// The saved mappings and the pads with none. `supported`: the system runs the setup.
    pub fn overview(&self, supported: bool) -> Result<MappingsOverview, ErrorCode> {
        Ok(MappingsOverview {
            supported,
            saved: self.saved()?,
            unmapped: self.unmapped.clone(),
        })
    }

    /// A controller with no mapping appeared.
    pub fn unmapped_added(&mut self, pad: UnmappedPad) {
        self.unmapped.retain(|p| p.id != pad.id);
        self.unmapped.push(pad);
        self.outbox.push(Notice::Unmapped(self.unmapped.clone()));
    }

    /// The unmapped controller `id` is gone, or has a mapping now.
    pub fn unmapped_gone(&mut self, id: u32) {
        let before = self.unmapped.len();
        self.unmapped.retain(|p| p.id != id);
        if self.unmapped.len() != before {
            self.outbox.push(Notice::Unmapped(self.unmapped.clone()));
        }
    }

    /// Starts the setup of the controller `id` (mapped or not), ending the one running.
    /// `padMappingNoDevice` when it is not connected.
    pub fn start(&mut self, pads: &mut dyn RawPads, id: u32) -> Result<MappingProgress, ErrorCode> {
        self.close(pads);
        let device = pads.open(id).ok_or(ErrorCode::PadMappingNoDevice)?;
        let active = Active {
            device,
            capture: Capture::new(),
        };
        let progress = active.progress();
        self.active = Some(active);
        self.outbox.push(Notice::Progress(progress.clone()));
        Ok(progress)
    }

    /// Reads the pad being set up and records what it pressed. Called at every poll.
    pub fn tick(&mut self, pads: &mut dyn RawPads) {
        let Some(active) = &mut self.active else {
            return;
        };
        let Some(sample) = pads.read(active.device.id) else {
            self.end(pads, EndReason::DeviceGone);
            return;
        };
        match active.capture.feed(&sample) {
            Feed::Idle => {}
            Feed::Captured(..) | Feed::Rejected { .. } => {
                self.outbox.push(Notice::Progress(active.progress()));
            }
        }
    }

    /// Skips the target asked or goes back to the previous one. `padMappingNotRunning` without a
    /// setup.
    pub fn step(&mut self, step: MappingStep) -> Result<MappingProgress, ErrorCode> {
        let active = self
            .active
            .as_mut()
            .ok_or(ErrorCode::PadMappingNotRunning)?;
        match step {
            MappingStep::Skip => active.capture.skip(),
            MappingStep::Back => active.capture.back(),
        }
        let progress = active.progress();
        self.outbox.push(Notice::Progress(progress.clone()));
        Ok(progress)
    }

    /// Stops the setup. Nothing running is not an error: the end it asked for has happened.
    pub fn cancel(&mut self, pads: &mut dyn RawPads) {
        if self.active.is_some() {
            self.end(pads, EndReason::Cancelled);
        }
    }

    /// Saves what was captured and gives it to the system: the controller is a gamepad from the
    /// next poll. The saved mappings after it. A failure leaves the setup running to try again:
    /// `padMappingNotRunning`, `padMappingNothingCaptured`, `padMappingRefused` (the system did
    /// not take the line), `padMappingsReadFailed` / `padMappingsWriteFailed` (the file is left
    /// as it was; the system has the mapping for this run).
    pub fn save(&mut self, pads: &mut dyn RawPads) -> Result<Vec<SavedMapping>, ErrorCode> {
        let active = self
            .active
            .as_ref()
            .ok_or(ErrorCode::PadMappingNotRunning)?;
        let name = active.device.name.clone().unwrap_or_default();
        let line = active
            .capture
            .line(&active.device.guid, &name, &pads.platform())
            .ok_or(ErrorCode::PadMappingNothingCaptured)?;
        // The file first as to its readability, then the system, then the file: a line the system
        // refuses is never saved, and a file that does not read is never written over.
        self.saved()?;
        pads.add_mapping(&line).map_err(|e| {
            log::warn!("padMappingRefused {line}: {e}");
            ErrorCode::PadMappingRefused
        })?;
        let entry = SavedMapping {
            guid: active.device.guid.clone(),
            name: if name.is_empty() {
                "Controller".to_owned()
            } else {
                name
            },
            line,
        };
        let all = self.store.save(entry).map_err(|e| self.store_failed(e))?;
        self.outbox.push(Notice::Saved(all.clone()));
        self.end(pads, EndReason::Saved);
        Ok(all)
    }

    /// Forgets the saved mapping of `guid`: the system gets the remaining ones only, so a pad that
    /// had it is unmapped again. The saved mappings after it.
    pub fn delete(
        &mut self,
        pads: &mut dyn RawPads,
        guid: &str,
    ) -> Result<Vec<SavedMapping>, ErrorCode> {
        let all = self.store.delete(guid).map_err(|e| self.store_failed(e))?;
        let lines: Vec<String> = all.iter().map(|m| m.line.clone()).collect();
        pads.reset_mappings(&lines).map_err(|e| {
            log::warn!("padMappingRefused after deleting {guid}: {e}");
            ErrorCode::PadMappingRefused
        })?;
        self.outbox.push(Notice::Saved(all.clone()));
        Ok(all)
    }

    fn store_failed(&self, e: StoreError) -> ErrorCode {
        let path = self.store.path().display();
        match e {
            StoreError::Read(e) => {
                log::warn!("padMappingsReadFailed {path}: {e}");
                ErrorCode::PadMappingsReadFailed {
                    cause: IoCause::of(&e),
                }
            }
            StoreError::Write(e) => {
                log::warn!("padMappingsWriteFailed {path}: {e}");
                ErrorCode::PadMappingsWriteFailed {
                    cause: IoCause::of(&e),
                }
            }
        }
    }

    /// Closes the pad of the running setup, if any, without telling anyone.
    fn close(&mut self, pads: &mut dyn RawPads) {
        if let Some(active) = self.active.take() {
            pads.close(active.device.id);
        }
    }

    fn end(&mut self, pads: &mut dyn RawPads, reason: EndReason) {
        self.close(pads);
        self.outbox.push(Notice::Ended(MappingEnded { reason }));
    }
}
