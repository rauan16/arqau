"""Company roles: every company endpoint against every kind of caller."""

import ast
import json
import re
import unittest
from datetime import timedelta
from pathlib import Path

from sqlalchemy import select, text

from app.core.clock import local_today
from app.main import app
from app.models import AuditLog
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase

SALARY = 30_000_000  # what EwaLifecycleCase.onboard uses


class CompanyCase(EwaLifecycleCase):
    async def call(self, user: dict | None, method: str, path: str, body=None):
        return await self.client.request(method, path, json=body, headers=user["h"] if user else {})

    async def ok(self, user, method, path, body=None, status=200):
        response = await self.call(user, method, path, body)
        self.assertEqual(response.status_code, status, f"{method} {path}: {response.text}")
        return response.json() if response.content else None

    async def hire(self, owner: dict, company: str, email: str, **extra) -> dict:
        user = await self.register(email)
        response = await self.invite(owner, company, email, **extra)
        self.assertEqual(response.status_code, 201, response.text)
        accepted = await self.accept(user, response.json()["id"])
        self.assertEqual(accepted.status_code, 200, accepted.text)
        employment = accepted.json()["employment"]
        return {**user, "email": email, "employment": employment["id"],
                "salary": await self.salary_of(employment["id"]), "employee": employment["employee_id"]}

    async def give(self, owner, company, person, role="manager", department=None) -> str:
        return (await self.ok(owner, "POST", f"/employers/{company}/members", {
            "employment_id": person["employment"], "role": role, "department_id": department}, 201))["id"]

    async def snapshot(self) -> dict:
        """Every row that a company action could change."""
        async with self.sessions() as session:
            return {
                table: [tuple(row) for row in await session.execute(text(f"SELECT * FROM {table} ORDER BY id"))]
                for table in ("employers", "employer_admins", "departments", "employments", "salary_profiles",
                              "ewa_policies", "wage_access_requests", "audit_logs", "invitations", "email_outbox")
            }

    async def world(self) -> dict:
        """One company with two departments, and everyone who might knock on its door."""
        owner = await self.register("owner@example.com")
        c = await self.employer(owner, "Alpha")
        sales = (await self.ok(owner, "POST", f"/employers/{c}/departments", {"name": "Sales"}, 201))["id"]
        stock = (await self.ok(owner, "POST", f"/employers/{c}/departments", {"name": "Stock"}, 201))["id"]
        w = {"owner": owner, "c": c, "sales": sales, "stock": stock}
        w["worker"] = await self.hire(owner, c, "worker@example.com", department_id=sales)
        w["other"] = await self.hire(owner, c, "other@example.com", department_id=stock)
        w["manager"] = await self.hire(owner, c, "manager@example.com")
        w["head"] = await self.hire(owner, c, "head@example.com", department_id=sales)
        w["revoked"] = await self.hire(owner, c, "revoked@example.com", department_id=sales)
        w["former"] = await self.hire(owner, c, "former@example.com", department_id=sales)
        w["manager_member"] = await self.give(owner, c, w["manager"])
        w["head_member"] = await self.give(owner, c, w["head"], department=sales)
        revoked = await self.give(owner, c, w["revoked"], "owner")
        await self.ok(owner, "DELETE", f"/employers/{c}/members/{revoked}", status=204)
        await self.give(owner, c, w["former"], "manager")
        await self.ok(owner, "POST", f"/employments/{w['former']['employment']}/end", {})
        rival = await self.register("rival@example.com")
        w["rival"], w["rival_c"] = rival, await self.employer(rival, "Beta")
        w["rival_worker"] = await self.hire(rival, w["rival_c"], "rworker@example.com")
        for name in ("worker", "other"):
            w[f"{name}_request"] = (await self.request(w[name], 1000)).json()["id"]
        w["invitation"] = (await self.invite(owner, c, "invitee@example.com", department_id=stock)).json()["id"]
        w["owner_member"] = next(
            m["id"] for m in await self.ok(owner, "GET", f"/employers/{c}/members") if m["is_you"]
        )
        return w


#        method, path, body,                                             manager, head (Sales only)
READS = [
    ("GET", "/employers/{c}", None, 200, 200),
    ("GET", "/employers/{c}/overview", None, 200, 200),
    ("GET", "/employers/{c}/departments", None, 200, 200),
    ("GET", "/employers/{c}/employees", None, 200, 200),
    ("GET", "/employers/{c}/ewa/policy", None, 200, 200),
    ("GET", "/ewa/employers/{c}/requests", None, 200, 200),
    ("GET", "/employers/{c}/members", None, 403, 403),
    ("GET", "/employers/{c}/activity", None, 403, 403),
    ("GET", "/employers/{c}/invitations", None, 403, 403),
    ("GET", "/employments/{worker}", None, 200, 200),
    ("GET", "/employments/{other}", None, 200, 404),
    ("GET", "/employees/{worker_person}", None, 200, 200),
    ("GET", "/employees/{other_person}", None, 200, 404),
    ("GET", "/salary-profiles/{worker_salary}", None, 403, 403),
    ("GET", "/salary-profiles/{other_salary}", None, 403, 404),
    ("GET", "/salary-profiles/employment/{worker}", None, 403, 403),
]
OWNER_WRITES = [
    ("PATCH", "/employers/{c}", {"display_name": "New"}),
    ("PUT", "/employers/{c}/ewa/policy", {"enabled": True, "max_access_percentage": 40}),
    ("POST", "/employers/{c}/departments", {"name": "IT"}),
    ("PATCH", "/employers/{c}/departments/{stock}", {"name": "Store"}),
    ("DELETE", "/employers/{c}/departments/{stock}", None),
    ("POST", "/employers/{c}/members", {"employment_id": "{worker}", "role": "manager", "department_id": None}),
    ("PATCH", "/employers/{c}/members/{head_member}", {"role": "owner", "department_id": None}),
    ("DELETE", "/employers/{c}/members/{owner_member}", None),
    ("POST", "/employers/{c}/employees/onboard",
     {"email": "rworker@example.com", "monthly_salary_amount_minor": 5}),
    ("POST", "/employers/{c}/invitations",
     {"email": "rworker@example.com", "monthly_salary_amount_minor": 5}),
    ("POST", "/employers/{c}/invitations/{invitation}/resend", None),
    ("POST", "/employers/{c}/invitations/{invitation}/withdraw", None),
    ("PATCH", "/employments/{worker}", {"department_id": "{stock}"}),
    ("POST", "/employments/{worker}/end", {}),
    ("POST", "/employments/{worker}/withdraw", None),
    ("PUT", "/salary-profiles/{worker_salary}", {"monthly_salary_amount_minor": 99}),
    ("POST", "/salary-profiles/",
     {"employment_id": "{worker}", "currency": "KZT", "monthly_salary_amount_minor": 9,
      "effective_from": "2026-01-01T00:00:00"}),
    ("POST", "/employments/", {"employee_id": "{worker_person}", "employer_id": "{c}"}),
    ("POST", "/ewa/employers/{c}/requests/{worker_request}/pay", None),
]
SHARED_WRITES = [
    ("PATCH", "/employments/{worker}", {"display_name": "X"}),
    ("POST", "/ewa/employers/{c}/requests/{worker_request}/approve", None),
    ("POST", "/ewa/employers/{c}/requests/{worker_request}/reject", None),
]


class PermissionMatrixTests(CompanyCase):
    def fill(self, w: dict, value):
        ids = {
            "c": w["c"], "sales": w["sales"], "stock": w["stock"], "head_member": w["head_member"],
            "owner_member": w["owner_member"], "worker_request": w["worker_request"], "invitation": w["invitation"],
            "worker": w["worker"]["employment"], "other": w["other"]["employment"],
            "worker_salary": w["worker"]["salary"], "other_salary": w["other"]["salary"],
            "worker_person": w["worker"]["employee"], "other_person": w["other"]["employee"],
        }
        return json.loads(re.sub(r"\{(\w+)\}", lambda m: ids[m[1]] if m[1] in ids else m[0], json.dumps(value)))

    async def test_every_endpoint_against_every_caller(self) -> None:
        w = await self.world()
        before = await self.snapshot()
        # No company rights at all. "revoked" was an owner, "former" a manager.
        nobody = ("rival", "rival_worker", "other", "revoked", "former")
        for method, path, body in [r[:3] for r in READS] + OWNER_WRITES + SHARED_WRITES:
            url, body = self.fill(w, path), self.fill(w, body)
            with self.subTest(caller="anonymous", call=f"{method} {path}"):
                self.assertEqual((await self.call(None, method, url, body)).status_code, 401)
            for caller in nobody:
                own = caller == "other" and "{other" in path
                with self.subTest(caller=caller, call=f"{method} {path}"):
                    response = await self.call(w[caller], method, url, body)
                    self.assertIn(response.status_code, (200,) if own else (403, 404), response.text)
            # The employee the record describes cannot change it either.
            if method != "GET":
                with self.subTest(caller="worker", call=f"{method} {path}"):
                    self.assertIn((await self.call(w["worker"], method, url, body)).status_code, (403, 404))
        for method, path, body, manager, head in READS:
            url = self.fill(w, path)
            for caller, expected in (("owner", 200), ("manager", manager), ("head", head)):
                with self.subTest(caller=caller, call=f"{method} {path}"):
                    self.assertEqual((await self.call(w[caller], method, url)).status_code, expected)
        for method, path, body in OWNER_WRITES:
            for caller in ("manager", "head"):
                with self.subTest(caller=caller, call=f"{method} {path}"):
                    response = await self.call(w[caller], method, self.fill(w, path), self.fill(w, body))
                    self.assertEqual(response.status_code, 403, response.text)
        # Not one refused call left a trace.
        self.assertEqual(await self.snapshot(), before)

    async def test_owner_can_do_everything(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        await self.ok(o, "PATCH", f"/employers/{c}", {"display_name": " New ", "registration_number": ""})
        self.assertEqual((await self.ok(o, "GET", f"/employers/{c}"))["display_name"], "New")
        await self.ok(o, "PUT", f"/employers/{c}/ewa/policy", {"enabled": True, "max_access_percentage": 40})
        await self.ok(o, "PATCH", f"/employers/{c}/departments/{w['stock']}", {"name": "Store"})
        await self.ok(o, "PATCH", f"/employments/{w['worker']['employment']}", {"department_id": w["stock"]})
        await self.ok(o, "PUT", f"/salary-profiles/{w['worker']['salary']}", {"monthly_salary_amount_minor": 99})
        await self.ok(o, "GET", f"/salary-profiles/{w['worker']['salary']}")
        self.assertEqual((await self.act(o, c, w["worker_request"], "approve")).status_code, 200)
        self.assertEqual((await self.act(o, c, w["worker_request"], "pay")).status_code, 200)

    async def test_no_company_route_is_missing_from_the_matrix(self) -> None:
        """A new endpoint must be added above, or this fails."""
        def shape(method, path):
            return method, re.sub(r"\{\w+\}", "{}", path)

        tested = {shape(m, p) for m, p, *_ in READS} | {shape(m, p) for m, p, _ in OWNER_WRITES + SHARED_WRITES}
        elsewhere = {  # the caller's own companies, invitations and profile
            ("POST", "/employers/"), ("GET", "/employers/mine"), ("GET", "/employers/memberships"),
            ("GET", "/employments/invitations"), ("POST", "/employments/{}/accept"),
            ("POST", "/employments/{}/decline"), ("POST", "/employees/"),
        }
        routes = {
            shape(method.upper(), path)
            for path, methods in app.openapi()["paths"].items() for method in methods
            if re.match(r"/(employers|employments|employees|salary-profiles|ewa/employers)/", path)
        }
        self.assertEqual(routes - tested - elsewhere, set())


class ManagerBoundaryTests(CompanyCase):
    async def test_managers_never_receive_salaries(self) -> None:
        w = await self.world()
        c = w["c"]
        for caller in ("manager", "head"):
            for path in (f"/employers/{c}/employees", f"/employers/{c}/overview", f"/employers/{c}/departments",
                         f"/ewa/employers/{c}/requests", f"/employers/{c}",
                         f"/employments/{w['worker']['employment']}", f"/employees/{w['worker']['employee']}"):
                with self.subTest(caller=caller, path=path):
                    text_ = (await self.call(w[caller], "GET", path)).text
                    self.assertNotIn(str(SALARY), text_)
                    self.assertNotIn(w["worker"]["salary"], text_)
            overview = await self.ok(w[caller], "GET", f"/employers/{c}/overview")
            self.assertIsNone(overview["payroll"])
            self.assertEqual({d["payroll"] for d in overview["departments"]}, {None})
            for path in ("/admin/audit-logs", f"/admin/audit-logs?employer_id={c}"):
                self.assertEqual((await self.call(w[caller], "GET", path)).status_code, 403)
        # Their own salary stays visible to them.
        await self.ok(w["head"], "GET", f"/salary-profiles/{w['head']['salary']}")

    async def test_department_manager_sees_and_handles_only_their_department(self) -> None:
        w = await self.world()
        head, c = w["head"], w["c"]
        people = await self.ok(head, "GET", f"/employers/{c}/employees")
        self.assertEqual({p["department_name"] for p in people}, {"Sales"})
        self.assertNotIn(w["other"]["employment"], [p["employment_id"] for p in people])
        listed = await self.ok(head, "GET", f"/ewa/employers/{c}/requests")
        self.assertEqual([r["id"] for r in listed], [w["worker_request"]])
        overview = await self.ok(head, "GET", f"/employers/{c}/overview")
        self.assertEqual([d["name"] for d in overview["departments"]], ["Sales"])
        self.assertEqual((overview["pending"]["count"], overview["active_employees"]), (1, 3))
        for action, refusal in (("approve", 404), ("reject", 404), ("pay", 403)):
            self.assertEqual((await self.act(head, c, w["other_request"], action)).status_code, refusal)
        self.assertEqual((await self.act(head, c, w["worker_request"], "approve")).status_code, 200)

        await self.ok(head, "PATCH", f"/employments/{w['worker']['employment']}", {"display_name": "Ann"})
        self.assertEqual((await self.call(
            head, "PATCH", f"/employments/{w['other']['employment']}", {"display_name": "Bob"})).status_code, 404)

        # Someone who left the department is out of view, except for what they asked for while in it.
        await self.ok(w["owner"], "PATCH", f"/employments/{w['worker']['employment']}", {"department_id": w["stock"]})
        listed = await self.ok(head, "GET", f"/ewa/employers/{c}/requests")
        self.assertEqual([r["id"] for r in listed], [w["worker_request"]])
        self.assertEqual((await self.call(head, "GET", f"/employments/{w['worker']['employment']}")).status_code, 404)
        people = await self.ok(head, "GET", f"/employers/{c}/employees")
        self.assertNotIn(w["worker"]["employment"], [p["employment_id"] for p in people])

    async def test_no_one_handles_their_own_request(self) -> None:
        w = await self.world()
        for name in ("manager", "head"):
            mine = (await self.request(w[name], 700)).json()["id"]
            for action, refusal in (("approve", 409), ("reject", 409), ("pay", 403)):
                self.assertEqual((await self.act(w[name], w["c"], mine, action)).status_code, refusal)
        self.assertEqual((await self.act(w["manager"], w["c"], mine, "approve")).status_code, 200)

    async def test_only_an_owner_marks_an_approved_request_as_paid(self) -> None:
        w = await self.world()
        c, rid = w["c"], w["worker_request"]
        admin = await self.register("platform@example.com")
        await self.set_role(admin, "super_admin")
        self.assertEqual((await self.act(w["head"], c, rid, "approve")).status_code, 200)
        approved = await self.snapshot()
        # Straight to the API, as nobody is stopped by a missing button.
        for name, caller in (("head", w["head"]), ("manager", w["manager"]), ("worker", w["worker"]), ("platform", admin)):
            with self.subTest(caller=name):
                self.assertEqual((await self.act(caller, c, rid, "pay")).status_code, 403)
        [membership] = await self.ok(w["manager"], "GET", "/employers/memberships")
        self.assertIn("requests.decide", membership["permissions"])
        self.assertNotIn("requests.pay", membership["permissions"])
        # Neither the request, nor the log, nor the emails changed.
        self.assertEqual(await self.snapshot(), approved)

        self.assertEqual((await self.act(w["owner"], c, rid, "pay")).status_code, 200)
        async with self.sessions() as session:
            paid = (await session.execute(text(
                "SELECT actor_user_id FROM audit_logs WHERE action = 'WITHDRAWAL_PAID' AND entity_id = :id"), {"id": rid})).scalars().all()
        self.assertEqual(paid, [w["owner"]["id"]])
        mine = await self.ok(w["worker"], "GET", "/ewa/requests")
        self.assertEqual({r["id"]: r["status"] for r in mine}[rid], "paid")

    async def test_finance_flag_only_takes_rights_away(self) -> None:
        w = await self.world()
        for name in ("owner", "manager"):
            await self.set_role(w[name], "finance_manager")
        [as_owner] = await self.ok(w["owner"], "GET", "/employers/memberships")
        self.assertFalse(any("edit" in p or "manage" in p or "decide" in p for p in as_owner["permissions"]))
        self.assertIn("salary.view", as_owner["permissions"])
        [as_manager] = await self.ok(w["manager"], "GET", "/employers/memberships")
        self.assertEqual(as_manager["permissions"], ["company.view", "employees.view", "requests.view"])
        people = await self.ok(w["manager"], "GET", f"/employers/{w['c']}/employees")
        self.assertEqual({p["monthly_salary_amount_minor"] for p in people}, {None})


class AccessManagementTests(CompanyCase):
    async def test_nobody_can_promote_themselves(self) -> None:
        w = await self.world()
        c = w["c"]
        for name, member in (("manager", w["manager_member"]), ("head", w["head_member"])):
            for role in ("owner", "manager"):
                response = await self.call(w[name], "PATCH", f"/employers/{c}/members/{member}",
                                           {"role": role, "department_id": None})
                self.assertEqual(response.status_code, 403)
            response = await self.call(w[name], "POST", "/admin/employer-admins",
                                       {"user_id": w[name]["id"], "employer_id": c, "role": "owner"})
            self.assertEqual(response.status_code, 403)
        # An owner elsewhere, with ids of this company in every place that takes one.
        rival, beta = w["rival"], w["rival_c"]
        for method, path, body in (
            ("POST", f"/employers/{beta}/members",
             {"employment_id": w["worker"]["employment"], "role": "owner", "department_id": None}),
            ("PATCH", f"/employers/{beta}/members/{w['head_member']}", {"role": "manager", "department_id": None}),
            ("DELETE", f"/employers/{beta}/members/{w['head_member']}", None),
            ("PATCH", f"/employers/{beta}/departments/{w['sales']}", {"name": "Mine"}),
            ("DELETE", f"/employers/{beta}/departments/{w['sales']}", None),
            ("PATCH", f"/employments/{w['rival_worker']['employment']}", {"department_id": w["sales"]}),
            ("POST", f"/ewa/employers/{beta}/requests/{w['worker_request']}/approve", None),
        ):
            with self.subTest(path=path, body=body):
                self.assertEqual((await self.call(rival, method, path, body)).status_code, 404)

    async def test_access_goes_only_to_active_employees(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        invited = await self.offer(o, c, await self.register("invitee@example.com"))
        for employment in (invited, w["former"]["employment"], w["manager"]["employment"]):
            response = await self.call(o, "POST", f"/employers/{c}/members",
                                       {"employment_id": employment, "role": "manager", "department_id": None})
            self.assertEqual(response.status_code, 409, response.text)
        body = {"employment_id": w["worker"]["employment"], "role": "manager"}
        # "Whole company" has to be said, not forgotten.
        self.assertEqual((await self.call(o, "POST", f"/employers/{c}/members", body)).status_code, 422)
        body |= {"role": "owner", "department_id": w["sales"]}
        self.assertEqual((await self.call(o, "POST", f"/employers/{c}/members", body)).status_code, 400)
        body |= {"role": "admin", "department_id": None}
        self.assertEqual((await self.call(o, "POST", f"/employers/{c}/members", body)).status_code, 422)

    async def test_role_changes_apply_to_a_token_already_issued(self) -> None:
        w = await self.world()
        o, c, manager = w["owner"], w["c"], w["manager"]
        path = f"/employers/{c}/members/{w['manager_member']}"
        await self.ok(o, "PATCH", path, {"role": "owner", "department_id": None})
        await self.ok(manager, "GET", f"/employers/{c}/activity")
        await self.ok(o, "PATCH", path, {"role": "manager", "department_id": w["stock"]})
        self.assertEqual((await self.call(manager, "GET", f"/employers/{c}/activity")).status_code, 403)
        self.assertEqual({p["department_name"] for p in await self.ok(manager, "GET", f"/employers/{c}/employees")}, {"Stock"})
        await self.ok(o, "DELETE", path, status=204)
        self.assertEqual((await self.call(manager, "GET", f"/employers/{c}/employees")).status_code, 404)
        self.assertEqual(await self.ok(manager, "GET", "/employers/memberships"), [])
        # Losing access is not losing the job.
        self.assertEqual((await self.ok(manager, "GET", f"/employments/{manager['employment']}"))["status"], "active")

    async def test_a_company_always_keeps_an_owner(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        mine = f"/employers/{c}/members/{w['owner_member']}"
        demote = {"role": "manager", "department_id": None}
        self.assertEqual((await self.call(o, "DELETE", mine)).status_code, 409)
        self.assertEqual((await self.call(o, "PATCH", mine, demote)).status_code, 409)
        second = await self.give(o, c, w["worker"], "owner")
        # An owner who cannot sign in, or cannot change anything, does not count.
        async with self.sessions() as session:
            await session.execute(text("UPDATE users SET is_active = false WHERE id = :u"), {"u": w["worker"]["id"]})
            await session.commit()
        self.assertEqual((await self.call(o, "DELETE", mine)).status_code, 409)
        async with self.sessions() as session:
            await session.execute(text("UPDATE users SET is_active = true WHERE id = :u"), {"u": w["worker"]["id"]})
            await session.commit()
        await self.set_role(w["worker"], "finance_manager")
        self.assertEqual((await self.call(o, "DELETE", mine)).status_code, 409)
        await self.set_role(w["worker"], "employee")
        await self.ok(o, "PATCH", mine, demote)
        self.assertEqual((await self.call(w["worker"], "DELETE", f"/employers/{c}/members/{second}")).status_code, 409)


class DepartmentTests(CompanyCase):
    async def test_names_are_unique_and_a_department_in_use_stays(self) -> None:
        w = await self.world()
        o, base = w["owner"], f"/employers/{w['c']}/departments"
        for name, status in ((" sALes ", 409), ("   ", 422), ("", 422), ("x" * 81, 422)):
            self.assertEqual((await self.call(o, "POST", base, {"name": name})).status_code, status, name)
        self.assertEqual((await self.call(o, "PATCH", f"{base}/{w['stock']}", {"name": "SALES"})).status_code, 409)
        # The same name in another company is fine.
        await self.ok(w["rival"], "POST", f"/employers/{w['rival_c']}/departments", {"name": "Sales"}, 201)
        self.assertEqual((await self.call(o, "DELETE", f"{base}/{w['stock']}")).status_code, 409)
        await self.ok(o, "PATCH", f"/employments/{w['other']['employment']}", {"department_id": None})
        # Somebody invited to it may still accept.
        self.assertEqual((await self.call(o, "DELETE", f"{base}/{w['stock']}")).status_code, 409)
        await self.ok(o, "POST", f"/employers/{w['c']}/invitations/{w['invitation']}/withdraw")
        await self.ok(o, "DELETE", f"{base}/{w['stock']}", status=204)
        self.assertEqual([d["name"] for d in await self.ok(o, "GET", base)], ["Sales"])
        self.assertEqual((await self.call(
            o, "PATCH", f"/employments/{w['other']['employment']}", {"department_id": w["stock"]})).status_code, 404)
        await self.ok(o, "POST", base, {"name": "Stock"}, 201)

    async def test_a_managers_department_cannot_disappear_under_them(self) -> None:
        """Without a department the manager would suddenly see the whole company."""
        w = await self.world()
        o, c = w["owner"], w["c"]
        empty = (await self.ok(o, "POST", f"/employers/{c}/departments", {"name": "New"}, 201))["id"]
        await self.ok(o, "PATCH", f"/employers/{c}/members/{w['head_member']}", {"role": "manager", "department_id": empty})
        self.assertEqual((await self.call(o, "DELETE", f"/employers/{c}/departments/{empty}")).status_code, 409)

    async def test_overview_adds_up(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        await self.act(o, c, w["worker_request"], "approve")
        await self.act(o, c, w["worker_request"], "pay")
        second = (await self.request(w["worker"], 500)).json()["id"]
        await self.act(o, c, second, "approve")
        view = await self.ok(o, "GET", f"/employers/{c}/overview")
        # worker, other, manager, head, revoked
        self.assertEqual((view["active_employees"], view["invited_employees"]), (5, 1))
        self.assertEqual(view["payroll"], {"amount_minor": 5 * SALARY, "employees": 5, "not_counted": 0, "hourly_employees": 0, "shifts_amount_minor": 0})
        self.assertEqual(view["pending"], {"count": 1, "amount_minor": 1000})
        self.assertEqual(view["approved_unpaid"], {"count": 1, "amount_minor": 500})
        self.assertEqual(view["paid_in_month"], {"count": 1, "amount_minor": 1000})
        # Two people asked, out of six who worked here this month.
        self.assertEqual((view["requested_in_month"], view["employed_in_month"]), (2, 6))
        rows = {d["name"]: d for d in view["departments"]}
        self.assertEqual(set(rows), {"Sales", "Stock", None})
        self.assertEqual((rows["Sales"]["active_employees"], rows["Sales"]["requests"]["amount_minor"]), (3, 1500))
        self.assertEqual((rows["Stock"]["requests"]["count"], rows["Stock"]["paid"]["count"]), (1, 0))
        self.assertEqual(sum(d["payroll"]["amount_minor"] for d in view["departments"]), 5 * SALARY)
        self.assertEqual(sum(d["active_employees"] for d in view["departments"]), 5)

        past = await self.ok(o, "GET", f"/employers/{c}/overview?month=2020-01")
        self.assertEqual((past["requests_by_status"], past["employed_in_month"], past["requested_in_month"]), ({}, 0, 0))
        for bad in ("2026-13", "2026", "x"):
            self.assertEqual((await self.call(o, "GET", f"/employers/{c}/overview?month={bad}")).status_code, 422)


class EndEmploymentTests(CompanyCase):
    async def test_history_stays_and_access_goes(self) -> None:
        w = await self.world()
        o, c, worker = w["owner"], w["c"], w["worker"]
        await self.give(o, c, worker, "manager", w["sales"])
        approved = (await self.request(worker, 700)).json()["id"]
        self.assertEqual((await self.act(o, c, approved, "approve")).status_code, 200)
        await self.ok(worker, "POST", "/transactions", {"type": "expense", "amount_minor": 5, "category": "Food"})

        ended = await self.ok(o, "POST", f"/employments/{worker['employment']}/end", {})
        self.assertEqual(
            {k: ended[k] for k in ("status", "cancelled_requests", "unpaid_requests", "unpaid_amount_minor", "access_removed")},
            {"status": "ended", "cancelled_requests": 1, "unpaid_requests": 1, "unpaid_amount_minor": 700, "access_removed": True},
        )
        self.assertEqual(ended["last_day"], local_today().isoformat())

        # The company side is closed to them at once, with the token they already have.
        for path in (f"/employers/{c}", f"/employers/{c}/employees", f"/ewa/employers/{c}/requests"):
            self.assertEqual((await self.call(worker, "GET", path)).status_code, 404)
        self.assertEqual((await self.request(worker, 100)).status_code, 400)
        self.assertEqual((await self.ok(worker, "GET", "/ewa/calculation"))["eligibility_reasons"], ["EMPLOYMENT_ENDED"])

        # Their own records stay theirs.
        own = {r["id"]: r["status"] for r in await self.ok(worker, "GET", "/ewa/requests")}
        self.assertEqual(own, {w["worker_request"]: "cancelled", approved: "approved"})
        self.assertEqual(len(await self.ok(worker, "GET", "/transactions")), 1)
        await self.ok(worker, "GET", f"/salary-profiles/{worker['salary']}")
        await self.ok(worker, "GET", f"/employments/{worker['employment']}")

        # The company keeps the record, can settle its debt, and can change nothing else.
        row = next(p for p in await self.ok(o, "GET", f"/employers/{c}/employees") if p["employment_id"] == worker["employment"])
        self.assertEqual((row["employment_status"], row["monthly_salary_amount_minor"]), ("ended", SALARY))
        self.assertEqual((await self.act(o, c, approved, "pay")).status_code, 200)
        for method, path, body in (
            ("PUT", f"/salary-profiles/{worker['salary']}", {"monthly_salary_amount_minor": 1}),
            ("PATCH", f"/employments/{worker['employment']}", {"display_name": "Z"}),
            ("POST", f"/employments/{worker['employment']}/end", {}),
            ("POST", f"/employments/{worker['employment']}/withdraw", None),
            ("POST", f"/employers/{c}/members", {"employment_id": worker["employment"], "role": "owner", "department_id": None}),
        ):
            self.assertEqual((await self.call(o, method, path, body)).status_code, 409, path)
        self.assertEqual((await self.act(worker, c, approved, "approve")).status_code, 403)
        response = await self.call(worker, "POST", f"/employments/{worker['employment']}/accept")
        self.assertEqual(response.status_code, 409)

    async def test_last_day_rules(self) -> None:
        w = await self.world()
        path = f"/employments/{w['worker']['employment']}/end"
        for day in (local_today() + timedelta(days=1), local_today() - timedelta(days=500)):
            self.assertEqual((await self.call(w["owner"], "POST", path, {"last_day": day.isoformat()})).status_code, 400)
        day = (local_today() - timedelta(days=3)).isoformat()
        self.assertEqual((await self.ok(w["owner"], "POST", path, {"last_day": day}))["last_day"], day)
        today = await self.hire(w["owner"], w["c"], "today@example.com", start_date=None)
        await self.ok(w["owner"], "POST", f"/employments/{today['employment']}/end", {})

    async def test_an_owner_who_leaves(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        # The only owner is also on the payroll.
        mine = (await self.onboard(o, c, "owner@example.com")).json()["employment"]
        self.assertEqual(mine["status"], "active")
        response = await self.call(o, "POST", f"/employments/{mine['id']}/end", {})
        self.assertEqual(response.status_code, 409)
        self.assertEqual((await self.ok(o, "GET", f"/employments/{mine['id']}"))["status"], "active")
        kept = await self.ok(o, "POST", f"/employments/{mine['id']}/end", {"keep_owner_access": True})
        self.assertFalse(kept["access_removed"])
        await self.ok(o, "GET", f"/employers/{c}/members")
        # The option is for owners only: a manager always loses access.
        gone = await self.ok(o, "POST", f"/employments/{w['manager']['employment']}/end", {"keep_owner_access": True})
        self.assertTrue(gone["access_removed"])

    async def test_a_former_employee_can_work_again(self) -> None:
        w = await self.world()
        worker = w["worker"]
        self.assertEqual((await self.act(w["owner"], w["c"], w["worker_request"], "approve")).status_code, 200)
        await self.ok(w["owner"], "POST", f"/employments/{worker['employment']}/end", {})
        offer = await self.invite(w["rival"], w["rival_c"], worker["email"])
        self.assertEqual(offer.status_code, 201, offer.text)
        self.assertEqual((await self.accept(worker, offer.json()["id"])).status_code, 200)
        # The new company neither sees nor is limited by what the old one approved.
        calc = await self.ok(worker, "GET", "/ewa/calculation")
        self.assertEqual((calc["reserved_amount_minor"], calc["withdrawals_this_period"]), (0, 0))
        self.assertEqual(await self.ok(w["rival"], "GET", f"/ewa/employers/{w['rival_c']}/requests"), [])
        self.assertEqual((await self.call(w["rival"], "GET", f"/employments/{worker['employment']}")).status_code, 404)
        self.assertEqual((await self.call(w["rival"], "GET", f"/salary-profiles/{worker['salary']}")).status_code, 404)
        # Two jobs at once are still refused.
        second = await self.invite(w["owner"], w["c"], worker["email"])
        self.assertEqual((await self.accept(worker, second.json()["id"])).status_code, 409)

    async def test_withdrawn_invitation_is_gone(self) -> None:
        w = await self.world()
        guest = await self.register("guest@example.com")
        offer = await self.offer(w["owner"], w["c"], guest)
        self.assertEqual((await self.call(w["owner"], "POST", f"/employments/{offer}/end", {})).status_code, 409)
        await self.ok(w["owner"], "POST", f"/employments/{offer}/withdraw")
        self.assertEqual(await self.ok(guest, "GET", "/employments/invitations"), [])
        self.assertEqual((await self.call(guest, "POST", f"/employments/{offer}/accept")).status_code, 409)
        again = await self.invite(w["owner"], w["c"], "guest@example.com")
        self.assertEqual((await self.accept(guest, again.json()["id"])).status_code, 200)


class PrivacyTests(CompanyCase):
    async def test_company_responses_never_contain_personal_finances(self) -> None:
        w = await self.world()
        worker, c = w["worker"], w["c"]
        secret = "ZEBRA"
        await self.ok(worker, "POST", "/transactions", {
            "type": "expense", "amount_minor": 777_771, "category": secret, "merchant": secret})
        await self.ok(worker, "POST", "/budgets", {"category": secret, "limit_minor": 777_772})
        await self.ok(worker, "POST", "/goals", {"title": secret, "target_minor": 777_773})
        await self.ok(worker, "POST", "/planned-bills", {
            "title": secret, "amount_minor": 777_774, "due_date": local_today().isoformat()}, 201)
        await self.ok(worker, "PUT", "/financial/settings", {"reserve_minor": 777_775})
        await self.ok(worker, "PUT", "/auth/onboarding", {"financial_pressure": secret})
        for caller in ("owner", "manager", "head"):
            for path in (*(p[1] for p in READS), "/admin/audit-logs", "/employers/memberships"):
                url = path.format(
                    c=c, worker=worker["employment"], other=w["other"]["employment"],
                    worker_person=worker["employee"], other_person=w["other"]["employee"],
                    worker_salary=worker["salary"], other_salary=w["other"]["salary"])
                text_ = (await self.call(w[caller], "GET", url)).text
                self.assertNotIn(secret, text_, url)
                self.assertNotIn("77777", text_, url)
            # Asking for the person's own endpoints returns the caller's data, whatever they send.
            for path in ("/transactions", "/budgets", "/goals", "/planned-bills"):
                self.assertEqual(await self.ok(w[caller], "GET", f"{path}?user_id={worker['id']}"), [])

    def test_company_code_cannot_reach_personal_finances(self) -> None:
        private = {"Transaction", "Budget", "Goal", "PlannedBill", "FinancialSettings", "Onboarding", "EarnedWages"}
        services = {"money_overview", "financial_context_service", "ai_copilot", "ai_decision", "ai_service"}
        root = Path(__file__).resolve().parents[1] / "app"
        for name in ("api/v1/company", "api/v1/employers", "api/v1/employments", "api/v1/employees",
                     "api/v1/salary", "api/v1/rbac", "core/authorization", "services/company_service",
                     "schemas/company", "schemas/invitation", "api/v1/invitations", "api/v1/dev_emails",
                     "services/invitation_service", "services/notification_service", "services/email_service",
                     "services/email_templates"):
            tree = ast.parse((root / f"{name}.py").read_text(encoding="utf-8"))
            used = {n.name for i in ast.walk(tree) if isinstance(i, (ast.Import, ast.ImportFrom)) for n in i.names}
            used |= {part for i in ast.walk(tree) if isinstance(i, ast.ImportFrom) for part in (i.module or "").split(".")}
            used |= {n.attr for n in ast.walk(tree) if isinstance(n, ast.Attribute)}
            self.assertEqual(used & (private | services), set(), name)

    async def test_names_belong_to_the_company_that_typed_them(self) -> None:
        w = await self.world()
        person = await self.register("private.name@example.com")
        mine = await self.offer(w["owner"], w["c"], person)
        record = (await self.ok(w["owner"], "GET", f"/employments/{mine}"))["employee_id"]
        theirs = (await self.link(w["rival"], record, w["rival_c"])).json()["id"]
        await self.ok(w["rival"], "PATCH", f"/employments/{theirs}",
                      {"display_name": "Beta name", "external_employee_id": "B-1"})
        async def seen(owner, company):
            return next(p for p in await self.ok(owner, "GET", f"/employers/{company}/employees")
                        if p["user_id"] == person["id"])
        # Before acceptance: only what this company typed, not the registered name.
        self.assertEqual((await seen(w["owner"], w["c"]))["display_name"], "private.name@example.com")
        self.assertIsNone((await seen(w["owner"], w["c"]))["external_employee_id"])
        self.assertEqual((await seen(w["rival"], w["rival_c"]))["display_name"], "Beta name")
        await self.ok(person, "POST", f"/employments/{mine}/accept")
        self.assertEqual((await seen(w["owner"], w["c"]))["display_name"], "private.name")
        view = await self.ok(w["owner"], "GET", f"/employees/{(await seen(w['owner'], w['c']))['id']}")
        self.assertEqual((view["display_name"], view["external_employee_id"]), ("private.name", None))


class ActivityTests(CompanyCase):
    async def test_every_action_is_written_with_who_and_whom(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        await self.ok(o, "PUT", f"/salary-profiles/{w['other']['salary']}", {"monthly_salary_amount_minor": 5000})
        await self.ok(w["manager"], "PATCH", f"/employments/{w['worker']['employment']}", {"display_name": "Ann"})
        await self.act(w["manager"], c, w["worker_request"], "approve")
        await self.ok(o, "POST", f"/employments/{w['manager']['employment']}/end", {})
        helper = await self.give(o, c, w["other"], department=w["stock"])
        await self.ok(o, "DELETE", f"/employers/{c}/members/{helper}", status=204)
        await self.ok(o, "POST", f"/employments/{w['head']['employment']}/end", {})
        items = (await self.ok(o, "GET", f"/employers/{c}/activity?limit=100"))["items"]
        found = {(i["action"], i["actor_name"], i["subject_name"]) for i in items}
        for expected in (
            ("EMPLOYER_CREATED", "owner", None),
            ("DEPARTMENT_CREATED", "owner", None),
            ("INVITATION_CREATED", "owner", "Ann"),
            ("INVITATION_CREATED", "owner", "invitee@example.com"),
            ("EMPLOYMENT_ACCEPTED", "Ann", "Ann"),
            ("EMPLOYER_ADMIN_ASSIGNED", "owner", "head"),
            ("EMPLOYER_ADMIN_REMOVED", "owner", "revoked"),
            ("SALARY_PROFILE_UPDATED", "owner", "other"),
            ("EMPLOYMENT_UPDATED", "manager", "Ann"),
            ("USER_REQUESTED_WITHDRAWAL", "Ann", "Ann"),
            ("WITHDRAWAL_APPROVED", "manager", "Ann"),
            ("EMPLOYMENT_ENDED", "owner", "manager"),
        ):
            self.assertIn(expected, found)
        # Losing access names the scope that was lost, on both ways out.
        removed = {i["subject_name"]: i["details"] for i in items if i["action"] == "EMPLOYER_ADMIN_REMOVED"}
        self.assertEqual(removed["other"], {"role": "manager", "department": "Stock"})
        self.assertEqual(removed["head"], {"role": "manager", "department": "Sales", "reason": "employment_ended"})
        self.assertEqual(removed["manager"], {"role": "manager", "reason": "employment_ended"})
        salary = next(i for i in items if i["action"] == "SALARY_PROFILE_UPDATED")
        self.assertEqual(salary["details"], {"before_minor": SALARY, "after_minor": 5000})
        self.assertEqual([i["created_at"] for i in items], sorted((i["created_at"] for i in items), reverse=True))

        first = await self.ok(o, "GET", f"/employers/{c}/activity?limit=2")
        second = await self.ok(o, "GET", f"/employers/{c}/activity?limit=100&offset={first['next_offset']}")
        self.assertEqual([i["id"] for i in first["items"] + second["items"]], [i["id"] for i in items])
        self.assertIsNone(second["next_offset"])

        # Another company's log knows nothing of this one.
        theirs = await self.ok(w["rival"], "GET", f"/employers/{w['rival_c']}/activity")
        self.assertFalse({i["id"] for i in theirs["items"]} & {i["id"] for i in items})

    async def test_entries_cannot_be_rewritten(self) -> None:
        w = await self.world()
        for change in ("edit", "delete"):
            async with self.sessions() as session:
                entry = (await session.execute(select(AuditLog).limit(1))).scalar_one()
                if change == "edit":
                    entry.action = "NOTHING_HAPPENED"
                else:
                    await session.delete(entry)
                with self.assertRaises(RuntimeError):
                    await session.commit()
        for method in ("POST", "PUT", "PATCH", "DELETE"):
            response = await self.call(w["owner"], method, f"/employers/{w['c']}/activity")
            self.assertEqual(response.status_code, 405)

    async def test_an_action_that_cannot_be_logged_does_not_happen(self) -> None:
        from unittest.mock import patch
        w = await self.world()
        o, c = w["owner"], w["c"]
        guest = await self.register("guest@example.com")
        before = await self.snapshot()
        calls = {
            "app.services.audit_service.record_audit_event": [
                ("PATCH", f"/employers/{c}", {"display_name": "New"}),
                ("POST", f"/employers/{c}/departments", {"name": "IT"}),
                ("POST", f"/employers/{c}/members", {"employment_id": w["worker"]["employment"], "role": "owner", "department_id": None}),
                ("DELETE", f"/employers/{c}/members/{w['head_member']}", None),
            ],
            "app.api.v1.employments.record_audit_event": [
                ("POST", f"/employments/{w['worker']['employment']}/end", {}),
                ("PATCH", f"/employments/{w['worker']['employment']}", {"display_name": "Ann"}),
                ("POST", "/employments/", {"employee_id": w["former"]["employee"], "employer_id": c}),
            ],
            "app.api.v1.salary.record_audit_event": [
                ("PUT", f"/salary-profiles/{w['worker']['salary']}", {"monthly_salary_amount_minor": 1}),
            ],
            "app.api.v1.employees.record_audit_event": [("POST", "/employees/", {"user_id": guest["id"]})],
        }
        for target, requests in calls.items():
            for method, path, body in requests:
                with self.subTest(path=path), patch(target, side_effect=OSError("log is unavailable")):
                    with self.assertRaises(OSError):
                        await self.call(o, method, path, body)
        self.assertEqual(await self.snapshot(), before)
        async with self.sessions() as session:
            people = await session.execute(text("SELECT id FROM employees WHERE user_id = :u"), {"u": guest["id"]})
            self.assertEqual(people.all(), [])


if __name__ == "__main__":
    unittest.main()
