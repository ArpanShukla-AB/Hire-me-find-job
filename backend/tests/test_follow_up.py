import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi import HTTPException

from app.api.gmail import FollowUpRequest, generate_follow_up


class FollowUpTests(unittest.TestCase):
    @patch("app.api.gmail._subject", return_value="user")
    @patch("app.api.gmail._service")
    def test_consent_required_before_reading_mail(self, service, subject):
        db = MagicMock()
        with self.assertRaises(HTTPException) as error:
            generate_follow_up("message", MagicMock(), FollowUpRequest(prompt="Ask for an update"), db)
        self.assertEqual(error.exception.status_code, 400)
        db.get.assert_not_called()
        service.assert_not_called()

    @patch("app.api.gmail._subject", return_value="user")
    @patch("app.api.gmail._service")
    def test_terminal_status_rejected_before_reading_mail(self, service, subject):
        db = MagicMock()
        db.get.return_value = SimpleNamespace(excluded_at=None, status="Rejected", status_override=None,
                                              subject="Application rejected", sender="Recruiter")
        with self.assertRaises(HTTPException) as error:
            generate_follow_up("message", MagicMock(), FollowUpRequest(prompt="Ask for an update", consent=True), db)
        self.assertEqual(error.exception.status_code, 409)
        service.assert_not_called()


if __name__ == "__main__":
    unittest.main()
