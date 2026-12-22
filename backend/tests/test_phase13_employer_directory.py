from __future__ import annotations

# This test suite reuses the existing isolated RBAC test harness.
from tests.test_phase13_rbac import Phase13RbacTests


class EmployerDirectoryTests(Phase13RbacTests):
    async def test_employer_mine_and_employee_directory_are_scoped(self) -> None:
        ctx = await self._build_two_tenants()
        a_headers = {"Authorization": f"Bearer {ctx['a']['access_token']}"}
        b_headers = {"Authorization": f"Bearer {ctx['b']['access_token']}"}

        mine = await self.client.get("/employers/mine", headers=a_headers)
        self.assertEqual(mine.status_code, 200, mine.text)
        self.assertEqual(mine.json()["id"], ctx["a_employer"])

        no_employer = await self.client.get("/employers/mine", headers=b_headers)
        self.assertEqual(no_employer.status_code, 404)

        own_directory = await self.client.get(
            f"/employers/{ctx['a_employer']}/employees", headers=a_headers
        )
        self.assertEqual(own_directory.status_code, 200, own_directory.text)
        own_ids = {employee["id"] for employee in own_directory.json()}
        self.assertIn(ctx["a_employee"], own_ids)
        self.assertIn(ctx["c_employee"], own_ids)
        self.assertNotIn(ctx["b_employee"], own_ids)

        cross_tenant = await self.client.get(
            f"/employers/{ctx['b_employer']}/employees", headers=a_headers
        )
        self.assertEqual(cross_tenant.status_code, 404)

    async def test_employer_can_link_existing_employee_by_email(self) -> None:
        ctx = await self._build_two_tenants()
        a_headers = {"Authorization": f"Bearer {ctx['a']['access_token']}"}
        new_user = await self._register("new-employee@example.com", name="New Employee")

        linked = await self.client.post(
            "/employees/",
            headers=a_headers,
            json={
                "email": "new-employee@example.com",
                "display_name": "New Employee",
                "external_employee_id": "EMP-NEW-01",
            },
        )
        self.assertEqual(linked.status_code, 200, linked.text)
        self.assertEqual(linked.json()["user_id"], new_user["user_id"])

        employment = await self.client.post(
            "/employments/",
            headers=a_headers,
            json={
                "employee_id": linked.json()["id"],
                "employer_id": ctx["a_employer"],
                "start_date": "2026-12-01T00:00:00",
            },
        )
        self.assertEqual(employment.status_code, 200, employment.text)

        directory = await self.client.get(
            f"/employers/{ctx['a_employer']}/employees", headers=a_headers
        )
        self.assertEqual(directory.status_code, 200, directory.text)
        self.assertIn(linked.json()["id"], {item["id"] for item in directory.json()})

    async def test_employee_link_by_email_requires_employer_scope(self) -> None:
        ctx = await self._build_two_tenants()
        plain_employee_headers = {"Authorization": f"Bearer {ctx['c']['access_token']}"}
        await self._register("target@example.com", name="Target")

        response = await self.client.post(
            "/employees/",
            headers=plain_employee_headers,
            json={"email": "target@example.com"},
        )
        self.assertEqual(response.status_code, 403, response.text)
