import base64
import unittest
from email import message_from_bytes
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi import HTTPException

from app.api.auth import GMAIL_COMPOSE_SCOPE
from app.api.gmail import SaveDraftRequest, save_gmail_draft, SendReplyRequest, send_reply


class GmailDraftTests(unittest.TestCase):
    @patch("app.api.gmail._subject", return_value="user")
    def test_requires_consent_before_loading_credentials(self, subject):
        db = MagicMock()
        with self.assertRaises(HTTPException) as error:
            save_gmail_draft("msg", SaveDraftRequest(body="Hello"), MagicMock(), db)
        self.assertEqual(error.exception.status_code, 400)
        db.get.assert_not_called()

    @patch("app.api.gmail._subject", return_value="user")
    def test_readonly_connection_cannot_create_drafts(self, subject):
        db = MagicMock()
        db.get.return_value = SimpleNamespace(scopes="https://www.googleapis.com/auth/gmail.readonly")
        with self.assertRaises(HTTPException) as error:
            save_gmail_draft("msg", SaveDraftRequest(body="Hello", consent=True), MagicMock(), db)
        self.assertEqual(error.exception.status_code, 403)

    @patch("app.api.gmail._subject", return_value="user")
    @patch("app.api.gmail.decrypt_refresh_token", return_value="token")
    @patch("app.api.gmail.build")
    @patch("app.api.gmail.settings")
    def test_creates_threaded_draft_without_sending(self, settings, build, decrypt, subject):
        settings.google_client_id = "client"
        settings.google_client_secret.get_secret_value.return_value = "secret"
        db = MagicMock()
        db.get.side_effect = [
            SimpleNamespace(scopes=GMAIL_COMPOSE_SCOPE, encrypted_refresh_token="encrypted"),
            SimpleNamespace(excluded_at=None, status="Applied", status_override=None, subject="Application", sender="Recruiter", thread_id="thread"),
        ]
        users = build.return_value.users.return_value
        users.threads.return_value.get.return_value.execute.return_value = {"messages": [{
            "id": "msg", "payload": {"headers": [
                {"name": "From", "value": "Recruiter <recruiter@example.com>"},
                {"name": "Subject", "value": "Application"},
                {"name": "Message-ID", "value": "<original@example.com>"},
            ]}}]}
        users.drafts.return_value.create.return_value.execute.return_value = {"id": "draft"}
        result = save_gmail_draft("msg", SaveDraftRequest(body="Hello", consent=True), MagicMock(), db)
        self.assertEqual(result, {"draft_id": "draft"})
        payload = users.drafts.return_value.create.call_args.kwargs["body"]["message"]
        self.assertEqual(payload["threadId"], "thread")
        mail = message_from_bytes(base64.urlsafe_b64decode(payload["raw"]))
        self.assertEqual(mail["To"], "recruiter@example.com")
        self.assertEqual(mail["In-Reply-To"], "<original@example.com>")
        users.messages.assert_not_called()
        users.drafts.return_value.send.assert_not_called()

    @patch("app.api.gmail._subject", return_value="user")
    @patch("app.api.gmail.decrypt_refresh_token", return_value="token")
    @patch("app.api.gmail.build")
    @patch("app.api.gmail.settings")
    def test_send_only_to_reviewed_recipient(self, settings, build, decrypt, subject):
        settings.google_client_id = "client"
        settings.google_client_secret.get_secret_value.return_value = "secret"
        db = MagicMock()
        records = [
            SimpleNamespace(email="me@example.com", scopes=GMAIL_COMPOSE_SCOPE, encrypted_refresh_token="encrypted"),
            SimpleNamespace(excluded_at=None, status="Applied", status_override=None, subject="Application", sender="Recruiter", thread_id="thread"),
        ]
        users = build.return_value.users.return_value
        users.threads.return_value.get.return_value.execute.return_value = {"messages": [{
            "id": "msg", "payload": {"headers": [
                {"name": "From", "value": "Recruiter <recruiter@example.com>"},
                {"name": "Subject", "value": "Application"},
                {"name": "Message-ID", "value": "<original@example.com>"},
            ]}}]}
        db.get.side_effect = records * 2
        reply = SendReplyRequest(body="Edited reply", sender="me@example.com",
                                 recipient="wrong@example.com", confirm_send=True)
        with self.assertRaises(HTTPException) as error:
            send_reply("msg", reply, MagicMock(), db)
        self.assertEqual(error.exception.status_code, 409)
        users.messages.assert_not_called()
        reply.recipient = "recruiter@example.com"
        send = users.messages.return_value.send
        send.return_value.execute.return_value = {"id": "sent"}
        self.assertEqual(send_reply("msg", reply, MagicMock(), db), {"message_id": "sent"})
        send.assert_called_once()
        send.return_value.execute.assert_called_once_with(num_retries=0)
        mail = message_from_bytes(base64.urlsafe_b64decode(send.call_args.kwargs["body"]["raw"]))
        self.assertEqual(mail["To"], reply.recipient)
        self.assertEqual(mail.get_payload().strip(), reply.body)
        users.drafts.assert_not_called()


if __name__ == "__main__":
    unittest.main()
