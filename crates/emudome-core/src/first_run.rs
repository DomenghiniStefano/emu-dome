//! First run (Trello #35, boards PrimoAvvio and Tel-PrimoAvvio): whether it shows at all. Pure;
//! the shell keeps the «done» marker on disk, the interface owns the steps
//! (`app/src/components/first-run/`).

/// Whether to show the first run: never once it was finished on this device, and never to a
/// library that is already set up (folders chosen or games in it: an existing user upgrading).
pub fn should_show(done_on_this_device: bool, library_set_up: bool) -> bool {
    !done_on_this_device && !library_set_up
}

#[cfg(test)]
mod tests {
    use super::should_show;

    #[test]
    fn shown_only_on_a_new_device_with_an_empty_library() {
        assert!(should_show(false, false));
        assert!(!should_show(true, false));
        assert!(!should_show(false, true));
        assert!(!should_show(true, true));
    }
}
