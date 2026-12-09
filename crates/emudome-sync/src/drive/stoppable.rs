//! A [`DriveApi`] whose calls end as soon as a flag is set: «Gioca senza aspettare» on the pull
//! before a game opens (`service::CloudService::skip_pull`). A call under way when the flag is
//! set is abandoned (its request dropped, as when the network fails) and ends with
//! [`SyncError::Cancelled`]; a call started after it ends so at once.
//!
//! It only ever cuts a Drive call, never the caller's own work between two calls: a local file
//! is written by the sync after its download returned and before the next call, so a flag set
//! meanwhile lets that write finish (it is on the local disk, milliseconds) and stops the next
//! call. To the caller, a cut call is a failed one, which every caller already handles: a
//! download cut is no bytes, a write to Drive cut may or may not have been done there, as after
//! a lost answer, and the next run finds it either way.

use std::collections::BTreeMap;
use std::future::Future;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use futures_util::future::{select, Either};

use super::{Account, ChangesPage, Content, Downloaded, DriveApi, Properties, Quota, RemoteFile};
use crate::SyncError;

/// How often a call under way looks at the flag.
const LOOK_EVERY: Duration = Duration::from_millis(50);

/// `drive`, its calls cut once `stop` is set.
pub struct Stoppable<'a, D> {
    drive: &'a D,
    stop: &'a AtomicBool,
}

impl<'a, D: DriveApi> Stoppable<'a, D> {
    pub fn new(drive: &'a D, stop: &'a AtomicBool) -> Self {
        Self { drive, stop }
    }

    /// `call`, or [`SyncError::Cancelled`] as soon as the flag is set.
    async fn until<T>(
        &self,
        what: &str,
        call: impl Future<Output = Result<T, SyncError>>,
    ) -> Result<T, SyncError> {
        if self.stopped() {
            return Err(SyncError::Cancelled);
        }
        let call = std::pin::pin!(call);
        let watch = std::pin::pin!(async {
            while !self.stopped() {
                tokio::time::sleep(LOOK_EVERY).await;
            }
        });
        match select(call, watch).await {
            Either::Left((result, _)) => result,
            Either::Right(((), _)) => {
                log::info!("drive: {what} abandoned: asked not to wait");
                Err(SyncError::Cancelled)
            }
        }
    }

    fn stopped(&self) -> bool {
        self.stop.load(Ordering::SeqCst)
    }
}

impl<D: DriveApi> DriveApi for Stoppable<'_, D> {
    async fn list(&self, parent: &str) -> Result<Vec<RemoteFile>, SyncError> {
        self.until("list", self.drive.list(parent)).await
    }

    async fn list_in(&self, parents: &[String]) -> Result<Vec<RemoteFile>, SyncError> {
        self.until("list_in", self.drive.list_in(parents)).await
    }

    async fn find(&self, parent: &str, name: &str) -> Result<Option<RemoteFile>, SyncError> {
        self.until("find", self.drive.find(parent, name)).await
    }

    async fn get(&self, id: &str) -> Result<RemoteFile, SyncError> {
        self.until("get", self.drive.get(id)).await
    }

    async fn find_tagged(&self, key: &str, value: &str) -> Result<Vec<RemoteFile>, SyncError> {
        self.until("find_tagged", self.drive.find_tagged(key, value))
            .await
    }

    async fn rename(&self, id: &str, name: &str) -> Result<RemoteFile, SyncError> {
        self.until("rename", self.drive.rename(id, name)).await
    }

    async fn create_folder(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
    ) -> Result<RemoteFile, SyncError> {
        self.until(
            "create_folder",
            self.drive.create_folder(parent, name, props),
        )
        .await
    }

    async fn create(
        &self,
        parent: &str,
        name: &str,
        props: &Properties,
        content: Content,
    ) -> Result<RemoteFile, SyncError> {
        self.until("create", self.drive.create(parent, name, props, content))
            .await
    }

    async fn update(
        &self,
        id: &str,
        props: &Properties,
        content: Content,
    ) -> Result<RemoteFile, SyncError> {
        self.until("update", self.drive.update(id, props, content))
            .await
    }

    async fn set_properties(
        &self,
        id: &str,
        props: &BTreeMap<String, Option<String>>,
    ) -> Result<RemoteFile, SyncError> {
        self.until("set_properties", self.drive.set_properties(id, props))
            .await
    }

    async fn copy(&self, id: &str, parent: &str, name: &str) -> Result<RemoteFile, SyncError> {
        self.until("copy", self.drive.copy(id, parent, name)).await
    }

    async fn download(&self, id: &str) -> Result<Vec<u8>, SyncError> {
        self.until("download", self.drive.download(id)).await
    }

    async fn download_to(
        &self,
        id: &str,
        to: &Path,
        progress: &(dyn Fn(u64) + Send + Sync),
    ) -> Result<Downloaded, SyncError> {
        // The caller owns `to` (a temporary name): a cut download leaves it for the caller to
        // delete, as a failed one does.
        self.until("download_to", self.drive.download_to(id, to, progress))
            .await
    }

    async fn list_all(&self) -> Result<Vec<RemoteFile>, SyncError> {
        self.until("list_all", self.drive.list_all()).await
    }

    async fn trash(&self, id: &str) -> Result<(), SyncError> {
        self.until("trash", self.drive.trash(id)).await
    }

    async fn quota(&self) -> Result<Quota, SyncError> {
        self.until("quota", self.drive.quota()).await
    }

    async fn account(&self) -> Result<Account, SyncError> {
        self.until("account", self.drive.account()).await
    }

    async fn changes_start(&self) -> Result<String, SyncError> {
        self.until("changes_start", self.drive.changes_start())
            .await
    }

    async fn changes(&self, token: &str) -> Result<ChangesPage, SyncError> {
        self.until("changes", self.drive.changes(token)).await
    }
}
