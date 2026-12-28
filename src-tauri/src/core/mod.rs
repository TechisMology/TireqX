//! TireqX Core — protocol- and UI-agnostic engine containing domain models, SQLite storage,
//! AES-256-GCM encryption, RFC 6265 Cookie Jar, and atomic workspace operations.

pub mod cookies;
pub mod crypto;
pub mod db;
pub mod models;
pub mod workspace;

pub use workspace::{
    append_request, create_environment_unique, ensure_collection, find_request, list_collections,
    list_environments, unique_collection_name, verify_key, EnsureCollectionOutcome, IfExists,
};
