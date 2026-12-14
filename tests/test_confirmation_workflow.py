import os
import tempfile
import unittest
from unittest.mock import patch

import db
from app import app, credential_cipher, local_assistant_reply


class ConfirmationWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        db.DATABASE_PATH = os.path.join(self.temp_dir.name, "test.db")
        db.init_db()
        app.config.update(TESTING=True, SECRET_KEY="test-secret")
        self.client = app.test_client()
        self.login("demo@example.com", "demo1234")

    def tearDown(self):
        self.temp_dir.cleanup()

    def login(self, email, password):
        response = self.client.post(
            "/api/auth/login", json={"email": email, "password": password}
        )
        self.assertEqual(response.status_code, 200)
        self.csrf = self.client.get("/api/me").get_json()["csrf_token"]

    def post(self, url, body):
        return self.client.post(
            url, json=body, headers={"X-CSRF-Token": self.csrf}
        )

    def test_create_task_is_not_saved_until_confirmed(self):
        proposal = self.post(
            "/api/actions",
            {
                "action_type": "create",
                "entity_type": "task",
                "proposed": {
                    "title": "Confirm before saving",
                    "description": "",
                    "priority": "High",
                    "status": "pending",
                    "due_date": None,
                    "category": "Work",
                },
            },
        )
        self.assertEqual(proposal.status_code, 201)
        action_id = proposal.get_json()["action"]["id"]
        self.assertFalse(any(
            task["title"] == "Confirm before saving"
            for task in self.client.get("/api/me").get_json()["tasks"]
        ))

        confirmed = self.post(f"/api/actions/{action_id}/confirm", {})
        self.assertEqual(confirmed.status_code, 200)
        self.assertTrue(any(
            task["title"] == "Confirm before saving"
            for task in self.client.get("/api/me").get_json()["tasks"]
        ))

    def test_cancelled_delete_leaves_task_unchanged(self):
        task = self.client.get("/api/me").get_json()["tasks"][0]
        proposal = self.post(
            "/api/actions",
            {"action_type": "delete", "entity_type": "task", "entity_id": task["id"]},
        )
        self.assertEqual(proposal.status_code, 201)
        action_id = proposal.get_json()["action"]["id"]
        cancelled = self.post(f"/api/actions/{action_id}/cancel", {})
        self.assertEqual(cancelled.status_code, 200)
        self.assertTrue(any(
            item["id"] == task["id"] for item in self.client.get("/api/me").get_json()["tasks"]
        ))
        self.assertEqual(self.post(f"/api/actions/{action_id}/confirm", {}).status_code, 404)

    def test_event_is_created_only_after_confirmation(self):
        proposal = self.post(
            "/api/actions",
            {
                "action_type": "create",
                "entity_type": "event",
                "proposed": {
                    "title": "Planning session",
                    "description": "",
                    "start_time": "2030-01-02T10:00:00+00:00",
                    "end_time": "2030-01-02T11:00:00+00:00",
                    "reminder_minutes": 10,
                },
            },
        )
        self.assertEqual(proposal.status_code, 201)
        action_id = proposal.get_json()["action"]["id"]
        self.assertFalse(any(
            event["title"] == "Planning session"
            for event in self.client.get("/api/me").get_json()["events"]
        ))
        self.assertEqual(self.post(f"/api/actions/{action_id}/confirm", {}).status_code, 200)
        self.assertTrue(any(
            event["title"] == "Planning session"
            for event in self.client.get("/api/me").get_json()["events"]
        ))
        conflict = self.post(
            "/api/actions",
            {
                "action_type": "create",
                "entity_type": "event",
                "proposed": {
                    "title": "Overlapping event",
                    "description": "",
                    "start_time": "2030-01-02T10:30:00+00:00",
                    "end_time": "2030-01-02T11:30:00+00:00",
                    "reminder_minutes": 10,
                },
            },
        )
        self.assertEqual(conflict.status_code, 201)
        conflict_action = conflict.get_json()["action"]
        self.assertEqual(conflict_action["proposed"]["conflicts"][0]["title"], "Planning session")
        self.assertEqual(
            self.post(f"/api/actions/{conflict_action['id']}/cancel", {}).status_code, 200
        )

    def test_mutation_requires_csrf_token(self):
        response = self.client.post(
            "/api/actions",
            json={"action_type": "delete", "entity_type": "task", "entity_id": 1},
        )
        self.assertEqual(response.status_code, 403)

    def test_invalid_action_payload_returns_bad_request(self):
        response = self.post("/api/actions", ["not", "an", "object"])
        self.assertEqual(response.status_code, 400)
        self.assertIn("JSON object", response.get_json()["error"])

    def test_assistant_suggests_free_slots_without_changing_calendar(self):
        reply, proposal = local_assistant_reply(
            "Find free time for studying this week", [], []
        )
        self.assertIn("open times", reply)
        self.assertGreaterEqual(reply.count("• "), 1)
        self.assertIsNone(proposal)

    def test_assistant_daily_plan_is_read_only(self):
        reply, proposal = local_assistant_reply(
            "Plan my day",
            [{"title": "Finish report", "priority": "High", "status": "pending"}],
            [],
        )
        self.assertIn("Finish report", reply)
        self.assertIsNone(proposal)

    def test_calendar_credentials_are_encrypted_at_rest(self):
        secret = b"oauth-refresh-token"
        encrypted = credential_cipher().encrypt(secret)
        self.assertNotEqual(encrypted, secret)
        self.assertEqual(credential_cipher().decrypt(encrypted), secret)

    def test_root_frontend_files_are_served(self):
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertIn(b"TaskPilot AI", page.data)
        self.assertIn(b"window.APP_CSRF_TOKEN", page.data)
        self.assertIn(b"/styles.css", page.data)
        self.assertIn(b"/app.js", page.data)
        css = self.client.get("/styles.css")
        script = self.client.get("/app.js")
        self.addCleanup(css.close)
        self.addCleanup(script.close)
        self.assertEqual(css.mimetype, "text/css")
        self.assertEqual(script.mimetype, "text/javascript")

    def test_static_root_entry_loads_standalone_pages_app(self):
        with open(os.path.join(app.root_path, "index.html"), encoding="utf-8") as page:
            content = page.read()
        self.assertIn('href="pages.css"', content)
        self.assertIn('src="pages.js"', content)
        self.assertIn("GitHub Pages demo", content)
        self.assertTrue(os.path.isfile(os.path.join(app.root_path, "pages.css")))
        self.assertTrue(os.path.isfile(os.path.join(app.root_path, "pages.js")))

    def test_github_pages_demo_files_are_served(self):
        page = self.client.get("/demo/")
        self.addCleanup(page.close)
        self.assertEqual(page.status_code, 200)
        self.assertIn(b"GitHub Pages demo", page.data)
        css = self.client.get("/demo/pages.css")
        self.addCleanup(css.close)
        self.assertEqual(css.mimetype, "text/css")
        script = self.client.get("/demo/pages.js")
        self.addCleanup(script.close)
        self.assertEqual(script.mimetype, "text/javascript")

    def test_demo_seed_can_be_disabled_for_public_deployment(self):
        previous_path = db.DATABASE_PATH
        try:
            with tempfile.TemporaryDirectory() as temp_dir:
                db.DATABASE_PATH = os.path.join(temp_dir, "production.db")
                with patch.dict(os.environ, {"SEED_DEMO_DATA": "false"}):
                    db.init_db()
                with db.connection() as conn:
                    self.assertEqual(conn.execute("SELECT COUNT(*) FROM users").fetchone()[0], 0)
        finally:
            db.DATABASE_PATH = previous_path


if __name__ == "__main__":
    unittest.main()
