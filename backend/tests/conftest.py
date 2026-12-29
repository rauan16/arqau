"""Shared isolation fixtures for the backend test suite."""

import os

import pytest

# Whatever the developer has configured, tests never reach an email provider.
os.environ["EMAIL_PROVIDER"] = "log"
os.environ.pop("RESEND_API_KEY", None)
# Most tests create their people by registering. test_registration_closed.py covers the default.
os.environ["REGISTRATION_OPEN"] = "true"


@pytest.fixture(autouse=True)
def reset_process_local_rate_limiters():
    """Keep tests independent while preserving rate-limit behaviour within each test."""
    from app.core.auth_rate_limit import _reset_all_limiters
    from app.core.rate_limit import (
        get_demo_provider_limiter,
        get_provider_limiter,
        get_total_limiter,
    )

    from app.services.ai_copilot import _provider_pause

    _provider_pause.reset()
    _reset_all_limiters()
    get_demo_provider_limiter().reset()
    get_provider_limiter().reset()
    get_total_limiter().reset()
    yield

# Hundreds of tests create accounts. Production keeps bcrypt's full cost; here the
# cheapest one runs the same code, and the suite is several times faster.
from app.core import security  # noqa: E402

security.pwd_context.update(bcrypt__rounds=4)
