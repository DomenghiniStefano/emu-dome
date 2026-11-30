//! The HTTP clients of the sync: reqwest on tokio, TLS by rustls with the ring provider and the
//! system's root certificates (`rustls-native-certs`: Windows' certificate store, the Linux
//! certificate files). Two of them: [`client`] for every request, [`upload_client`] for the
//! chunks of a resumable upload, the same but without a read timeout.
//!
//! Android: `rustls-native-certs` finds no roots there, so the app builds its client with
//! [`client_with_roots`] and Android's own trust store (`AndroidCAStore`, the system's
//! certificates, read on the Kotlin side through `emudome_platform::cloud::root_certificates`).

use std::sync::Arc;
use std::time::Duration;

use rustls::pki_types::CertificateDer;
use rustls::RootCertStore;

use crate::SyncError;

/// The `User-Agent` of every request: the app and its version, nothing about the user.
pub const USER_AGENT: &str = concat!("EmuDome/", env!("CARGO_PKG_VERSION"));

/// How long a connection may take to open.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
/// How long a request may go without receiving anything (a reply, a download). Not on the
/// upload client: reqwest counts it from the start of the request while its body is still going
/// up, so a chunk taking longer than this to send would fail every time on a slow line.
const READ_TIMEOUT: Duration = Duration::from_secs(60);

/// The client, with the system's root certificates. Reads the certificate store: build it once
/// and clone it (a clone shares the connections).
pub fn client() -> Result<reqwest::Client, SyncError> {
    client_with_roots(native_roots())
}

/// The client trusting `roots` only.
pub fn client_with_roots(
    roots: impl IntoIterator<Item = CertificateDer<'static>>,
) -> Result<reqwest::Client, SyncError> {
    build(roots, Some(READ_TIMEOUT))
}

/// The client of resumable upload chunks, with the system's root certificates: no read timeout
/// (see [`READ_TIMEOUT`]); the upload itself ends a chunk that stops moving
/// (`drive::rest::RestDrive::stall`).
pub fn upload_client() -> Result<reqwest::Client, SyncError> {
    upload_client_with_roots(native_roots())
}

/// The upload client ([`upload_client`]) trusting `roots` only.
pub fn upload_client_with_roots(
    roots: impl IntoIterator<Item = CertificateDer<'static>>,
) -> Result<reqwest::Client, SyncError> {
    build(roots, None)
}

fn native_roots() -> Vec<CertificateDer<'static>> {
    let found = rustls_native_certs::load_native_certs();
    for e in &found.errors {
        log::warn!("cloud: a system certificate could not be read: {e}");
    }
    found.certs
}

fn build(
    roots: impl IntoIterator<Item = CertificateDer<'static>>,
    read_timeout: Option<Duration>,
) -> Result<reqwest::Client, SyncError> {
    let mut store = RootCertStore::empty();
    let (added, ignored) = store.add_parsable_certificates(roots);
    if ignored > 0 {
        log::debug!("cloud: {ignored} system certificates not usable by rustls");
    }
    if added == 0 {
        log::warn!("cloud: no root certificate found: HTTPS requests will fail");
    }
    let tls = rustls::ClientConfig::builder_with_provider(Arc::new(
        rustls::crypto::ring::default_provider(),
    ))
    .with_safe_default_protocol_versions()
    .map_err(|e| SyncError::Request(format!("TLS set-up: {e}")))?
    .with_root_certificates(store)
    .with_no_client_auth();
    let builder = reqwest::Client::builder()
        .use_preconfigured_tls(tls)
        .user_agent(USER_AGENT)
        .connect_timeout(CONNECT_TIMEOUT);
    match read_timeout {
        Some(t) => builder.read_timeout(t),
        None => builder,
    }
    .build()
    .map_err(|e| SyncError::Request(e.without_url().to_string()))
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_client_builds_with_the_system_roots() {
        super::client().unwrap();
        super::client_with_roots(Vec::new()).unwrap();
        super::upload_client().unwrap();
        super::upload_client_with_roots(Vec::new()).unwrap();
    }
}
