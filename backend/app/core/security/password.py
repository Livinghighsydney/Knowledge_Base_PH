"""Password hashing/verification (bcrypt)."""
import bcrypt

# A valid bcrypt hash of a random string, computed once at import. Used to burn
# an equivalent amount of time when the account doesn't exist, so login can't be
# used as a timing oracle to enumerate valid emails.
_DUMMY_HASH = bcrypt.hashpw(b"timing-equalizer", bcrypt.gensalt()).decode("utf-8")


def hash_password(password: str) -> str:
    """Hash a plaintext password for storage."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def dummy_verify(password: str) -> None:
    """Run a throwaway bcrypt comparison to match the timing of a real verify.

    Call this on the no-such-user path so a missing account takes the same time
    as a wrong password for an existing one.
    """
    try:
        bcrypt.checkpw(password.encode("utf-8"), _DUMMY_HASH.encode("utf-8"))
    except ValueError:
        pass


def verify_password(password: str, hashed: str) -> bool:
    """Check a plaintext password against a stored hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        # Malformed/empty hash — treat as a failed match rather than crashing.
        return False
