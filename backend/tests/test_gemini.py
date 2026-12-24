import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from pydantic import SecretStr

from app.api import gmail


class GeminiTests(unittest.TestCase):
    @patch.object(gmail.settings, "gemini_api_key", SecretStr("test-only"))
    @patch.object(gmail, "_subject", return_value="user")
    @patch.object(gmail, "_service")
    @patch.object(gmail, "OpenAI")
    def test_selected_message_draft(self, client, service, subject):
        db = MagicMock()
        row = SimpleNamespace(excluded_at=None, status="Applied", status_override=None,
                              subject="Job application for Designer", sender="Recruiter",
                              thread_id="thread", message_id="selected")
        db.get.side_effect = [row, MagicMock()]
        db.scalars.return_value.first.return_value = row
        users = service.return_value.users.return_value
        users.threads.return_value.get.return_value.execute.return_value = {
            "messages": [{"id": "selected"}]}
        users.messages.return_value.get.return_value.execute.return_value = {
            "payload": {"headers": [{"name": "From", "value": "Sam <sam@example.com>"}]}}
        create = client.return_value.chat.completions.create
        create.return_value.choices[0].message.content = "Hi Sam, any updates?"
        body = gmail.FollowUpRequest(prompt="Ask for an update", consent=True)
        with patch.object(gmail, "_message_body", return_value="Designer role at Example"):
            draft = gmail.generate_follow_up("selected", MagicMock(), body, db)
        self.assertEqual(draft.generated_body, "Hi Sam, any updates?")
        self.assertEqual(client.call_args.kwargs["base_url"],
                         "https://generativelanguage.googleapis.com/v1beta/openai/")
        self.assertEqual(create.call_args.kwargs["model"], gmail.settings.gemini_model)
        context = create.call_args.kwargs["messages"][1]["content"]
        self.assertIn(body.prompt, context)
        self.assertIn("Designer role at Example", context)
        users.messages.return_value.send.assert_not_called()
        users.drafts.assert_not_called()
