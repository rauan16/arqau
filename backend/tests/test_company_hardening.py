"""Phase 2.1: department history, own salary, consent, audit details, tampered ids."""

from unittest.mock import patch

from app.services.invitation_service import invitation_token
from tests.test_company_roles import SALARY, CompanyCase


class DepartmentHistoryTests(CompanyCase):
    async def moved(self) -> dict:
        """The worker asked for money in Sales, moved to Stock and asked again."""
        w = await self.world()
        w["stock_head_member"] = await self.give(w["owner"], w["c"], w["other"], department=w["stock"])
        w["stock_head"] = w["other"]
        await self.ok(w["owner"], "PATCH", f"/employments/{w['worker']['employment']}", {"department_id": w["stock"]})
        response = await self.request(w["worker"], 2000)
        self.assertEqual(response.status_code, 200, response.text)
        w["old"], w["new"] = w["worker_request"], response.json()["id"]
        return w

    async def seen(self, user, company) -> dict:
        return {r["id"]: r for r in await self.ok(user, "GET", f"/ewa/employers/{company}/requests")}

    async def test_each_manager_sees_the_requests_made_in_their_department(self) -> None:
        w = await self.moved()
        c = w["c"]
        before, after = await self.seen(w["head"], c), await self.seen(w["stock_head"], c)
        self.assertEqual(set(before), {w["old"]})
        self.assertEqual(set(after), {w["new"], w["other_request"]})
        everything = {w["old"], w["new"], w["other_request"]}
        for whole_company in ("owner", "manager"):
            self.assertEqual(set(await self.seen(w[whole_company], c)), everything)
        # The old department does not learn where the person works now.
        self.assertEqual((before[w["old"]]["department_name"], before[w["old"]]["employment_status"]), ("Sales", None))
        self.assertEqual((after[w["new"]]["department_name"], after[w["new"]]["employment_status"]), ("Stock", "active"))

    async def test_neither_manager_can_act_for_the_other(self) -> None:
        w = await self.moved()
        for action, refusal in (("approve", 404), ("reject", 404), ("pay", 403)):
            self.assertEqual((await self.act(w["stock_head"], w["c"], w["old"], action)).status_code, refusal)
            self.assertEqual((await self.act(w["head"], w["c"], w["new"], action)).status_code, refusal)
        for manager, request in (("head", w["old"]), ("stock_head", w["new"])):
            self.assertEqual((await self.act(w[manager], w["c"], request, "approve")).status_code, 200)
            self.assertEqual((await self.act(w[manager], w["c"], request, "pay")).status_code, 403)

    async def test_overview_keeps_requests_with_the_department_that_had_them(self) -> None:
        w = await self.moved()
        path = f"/employers/{w['c']}/overview"
        sales, stock = await self.ok(w["head"], "GET", path), await self.ok(w["stock_head"], "GET", path)
        self.assertEqual(sales["pending"], {"count": 1, "amount_minor": 1000})
        self.assertEqual(stock["pending"], {"count": 2, "amount_minor": 3000})
        # "X of Y employed people asked" counts only people who still belong to the department.
        self.assertEqual((sales["requested_in_month"], stock["requested_in_month"]), (0, 2))
        self.assertLessEqual(stock["requested_in_month"], stock["employed_in_month"])
        whole = await self.ok(w["owner"], "GET", path)
        self.assertEqual(whole["pending"], {"count": 3, "amount_minor": 4000})
        self.assertEqual(
            {d["name"]: d["requests"]["amount_minor"] for d in whole["departments"] if d["requests"]["count"]},
            {"Sales": 1000, "Stock": 3000},
        )

    async def test_person_record_follows_the_person(self) -> None:
        w = await self.moved()
        for path in (f"/employments/{w['worker']['employment']}", f"/employees/{w['worker']['employee']}"):
            self.assertEqual((await self.call(w["head"], "GET", path)).status_code, 404)
            await self.ok(w["stock_head"], "GET", path)

    async def test_requests_from_before_any_department_stay_with_the_whole_company(self) -> None:
        w = await self.world()
        late = await self.hire(w["owner"], w["c"], "late@example.com")
        early = (await self.request(late, 500)).json()["id"]
        await self.ok(w["owner"], "PATCH", f"/employments/{late['employment']}", {"department_id": w["sales"]})
        self.assertNotIn(early, await self.seen(w["head"], w["c"]))
        self.assertEqual((await self.act(w["head"], w["c"], early, "approve")).status_code, 404)
        self.assertIn(early, await self.seen(w["owner"], w["c"]))
        self.assertEqual((await self.act(w["owner"], w["c"], early, "approve")).status_code, 200)

    async def test_revoked_manager_and_other_company_see_neither(self) -> None:
        w = await self.moved()
        c = w["c"]
        await self.ok(w["owner"], "DELETE", f"/employers/{c}/members/{w['head_member']}", status=204)
        await self.ok(w["owner"], "DELETE", f"/employers/{c}/members/{w['stock_head_member']}", status=204)
        for caller in ("head", "stock_head", "rival", "worker"):
            self.assertEqual((await self.call(w[caller], "GET", f"/ewa/employers/{c}/requests")).status_code, 404)
            for request in (w["old"], w["new"]):
                self.assertEqual((await self.act(w[caller], c, request, "approve")).status_code, 403)
        for request in (w["old"], w["new"]):  # through their own company
            self.assertEqual((await self.act(w["rival"], w["rival_c"], request, "approve")).status_code, 404)


class OwnSalaryTests(CompanyCase):
    OWN = "You cannot set your own salary. Another company owner must do it."

    async def pay(self, user, salary_id, amount):
        return await self.call(user, "PUT", f"/salary-profiles/{salary_id}", {"monthly_salary_amount_minor": amount})

    async def test_owner_cannot_change_their_own_salary_but_another_owner_can(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        boss = w["other"]
        await self.give(o, c, boss, "owner")
        before = await self.snapshot()
        response = await self.pay(boss, boss["salary"], 90_000_000)
        self.assertEqual((response.status_code, response.json()["detail"]), (403, self.OWN))
        response = await self.call(boss, "PUT", f"/salary-profiles/{boss['salary']}", {"payday_day": 1})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(await self.snapshot(), before)

        self.assertEqual((await self.pay(boss, w["worker"]["salary"], 31_000_000)).status_code, 200)
        self.assertEqual((await self.pay(o, boss["salary"], 32_000_000)).status_code, 200)
        entry = (await self.ok(boss, "GET", f"/employers/{c}/activity?limit=1"))["items"][0]
        self.assertEqual(
            (entry["action"], entry["actor_name"], entry["subject_name"], entry["details"]),
            ("SALARY_PROFILE_UPDATED", "owner", "other", {"before_minor": SALARY, "after_minor": 32_000_000}),
        )

    async def test_only_owner_can_set_it_once_and_never_change_it(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        mine = await self.onboard(o, c, "owner@example.com")
        self.assertEqual(mine.status_code, 201, mine.text)
        salary, employment = mine.json()["salary_profile"]["id"], mine.json()["employment"]["id"]
        self.assertEqual((await self.pay(o, salary, 90_000_000)).status_code, 403)
        # Leaving and hiring oneself again is not a way around it.
        await self.ok(o, "POST", f"/employments/{employment}/end", {"keep_owner_access": True})
        again = await self.onboard(o, c, "owner@example.com", monthly_salary_amount_minor=90_000_000)
        self.assertEqual((again.status_code, again.json()["detail"]), (403, self.OWN))
        person = mine.json()["employee"]["id"]
        linked = await self.ok(o, "POST", "/employments/", {"employee_id": person, "employer_id": c})
        response = await self.call(o, "POST", "/salary-profiles/", {
            "employment_id": linked["id"], "currency": "KZT", "monthly_salary_amount_minor": 90_000_000,
            "effective_from": "2026-01-01T00:00:00"})
        self.assertEqual(response.status_code, 403)
        # The company is not stuck: everything else works, and a second owner can do it.
        await self.give(o, c, w["worker"], "owner")
        await self.ok(w["worker"], "POST", "/salary-profiles/", {
            "employment_id": linked["id"], "currency": "KZT", "monthly_salary_amount_minor": 33_000_000,
            "effective_from": "2026-01-01T00:00:00"})

    async def test_with_another_owner_even_the_first_salary_is_theirs_to_set(self) -> None:
        w = await self.world()
        await self.give(w["owner"], w["c"], w["worker"], "owner")
        response = await self.onboard(w["owner"], w["c"], "owner@example.com")
        self.assertEqual((response.status_code, response.json()["detail"]), (403, self.OWN))
        offer = await self.invite(w["worker"], w["c"], "owner@example.com")
        self.assertEqual((await self.accept(w["owner"], offer.json()["id"])).status_code, 200)

    async def test_platform_admin_follows_the_same_rule(self) -> None:
        w = await self.world()
        await self.set_role(w["worker"], "super_admin")
        self.assertEqual((await self.pay(w["worker"], w["worker"]["salary"], 90_000_000)).status_code, 403)
        self.assertEqual((await self.pay(w["worker"], w["other"]["salary"], 31_000_000)).status_code, 200)


class ConsentTests(CompanyCase):
    async def test_a_company_cannot_link_someone_without_consent_by_naming_a_status(self) -> None:
        w = await self.world()
        victim = await self.register("victim@example.com")
        person = await self.ok(w["rival"], "POST", "/employees/", {"user_id": victim["id"]})
        for status in ("ended", "on_leave", "ACTIVE", None):
            with self.subTest(status=status):
                response = await self.link(w["rival"], person["id"], w["rival_c"], status=status)
                self.assertEqual(response.status_code, 422, response.text)
        linked = await self.link(w["rival"], person["id"], w["rival_c"], status="active")
        self.assertEqual(linked.json()["status"], "invited")
        # The company knows the email it typed, not the registered name.
        rows = await self.ok(w["rival"], "GET", f"/employers/{w['rival_c']}/employees")
        self.assertEqual({r["display_name"] for r in rows if r["id"] == person["id"]}, {"victim@example.com"})
        # A real employer is not blocked by it.
        offer = await self.invite(w["owner"], w["c"], "victim@example.com")
        self.assertEqual((await self.accept(victim, offer.json()["id"])).status_code, 200)


class AuditDetailTests(CompanyCase):
    async def raw(self, w, action) -> list[dict]:
        return await self.ok(w["owner"], "GET", f"/admin/audit-logs?limit=500&action={action}")

    async def test_every_changed_pay_term_is_recorded(self) -> None:
        w = await self.world()
        path = f"/salary-profiles/{w['worker']['salary']}"
        await self.ok(w["owner"], "PUT", path, {"payday_day": 7, "effective_from": "2026-02-01T00:00:00"})
        details = (await self.raw(w, "SALARY_PROFILE_UPDATED"))[0]["details"]
        self.assertEqual((details["before"]["payday_day"], details["after"]["payday_day"]), (None, 7))
        self.assertTrue(details["after"]["effective_from"].startswith("2026-02-01"))
        self.assertNotEqual(details["before"]["effective_from"], details["after"]["effective_from"])

    async def test_nothing_changed_nothing_recorded(self) -> None:
        w = await self.world()
        before = len(await self.raw(w, "SALARY_PROFILE_UPDATED"))
        await self.ok(w["owner"], "PUT", f"/salary-profiles/{w['worker']['salary']}", {"monthly_salary_amount_minor": SALARY})
        self.assertEqual(len(await self.raw(w, "SALARY_PROFILE_UPDATED")), before)

    async def test_the_first_salary_is_in_the_activity_log(self) -> None:
        w = await self.world()
        items = (await self.ok(w["owner"], "GET", f"/employers/{w['c']}/activity?limit=100"))["items"]
        first = [i for i in items if i["action"] == "SALARY_PROFILE_CREATED" and i["subject_name"] == "worker"]
        self.assertEqual([(i["actor_name"], i["details"]) for i in first], [("owner", {"amount_minor": SALARY})])

    async def test_no_action_survives_without_its_log_entry(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        guest = await self.register("guest@example.com")
        offer = await self.offer(o, c, guest)
        invitation = (await self.invite(o, c, "guest@example.com")).json()["id"]
        link = {"token": invitation_token(invitation)}
        spare = (await self.ok(o, "POST", f"/employers/{c}/departments", {"name": "Spare"}, 201))["id"]
        approved = (await self.request(w["head"], 900)).json()["id"]
        self.assertEqual((await self.act(o, c, approved, "approve")).status_code, 200)
        await self.register("new@example.com")
        requests = f"/ewa/employers/{c}/requests"
        calls = (
            (o, "POST", "/employers/", {"legal_name": "Second"}),
            (o, "PUT", f"/employers/{c}/ewa/policy", {"enabled": False, "max_access_percentage": 10}),
            (o, "PATCH", f"/employers/{c}/departments/{spare}", {"name": "Other"}),
            (o, "DELETE", f"/employers/{c}/departments/{spare}", None),
            (o, "PATCH", f"/employers/{c}/members/{w['head_member']}", {"role": "owner", "department_id": None}),
            (o, "POST", f"/employers/{c}/employees/onboard",
             {"email": "owner@example.com", "monthly_salary_amount_minor": 5}),
            (o, "POST", f"/employers/{c}/invitations",
             {"email": "new@example.com", "monthly_salary_amount_minor": 5}),
            (o, "POST", f"/employers/{c}/invitations/{invitation}/resend", None),
            (o, "POST", f"/employers/{c}/invitations/{invitation}/withdraw", None),
            (guest, "POST", "/invitations/accept", link),
            (None, "POST", "/invitations/decline", link),
            (o, "POST", f"/employments/{offer}/withdraw", None),
            (guest, "POST", f"/employments/{offer}/accept", None),
            (guest, "POST", f"/employments/{offer}/decline", None),
            (o, "PUT", f"/salary-profiles/{w['worker']['salary']}", {"monthly_salary_amount_minor": 5}),
            (o, "POST", f"/employments/{w['worker']['employment']}/end", {}),
            (o, "POST", f"{requests}/{w['worker_request']}/approve", None),
            (o, "POST", f"{requests}/{w['worker_request']}/reject", None),
            (o, "POST", f"{requests}/{approved}/pay", None),
            (w["worker"], "POST", "/ewa/request", {"amount_minor": 700}),
            (w["worker"], "POST", f"/ewa/requests/{w['worker_request']}/cancel", None),
        )
        before = await self.snapshot()
        for user, method, path, body in calls:
            with self.subTest(call=f"{method} {path}"):
                with patch("app.services.audit_service.AuditLog", side_effect=OSError("log is unavailable")):
                    with self.assertRaises(OSError):
                        await self.call(user, method, path, body)
                self.assertEqual(await self.snapshot(), before)
        # The same calls do work when the log does.
        self.assertEqual((await self.call(*calls[-1])).status_code, 200)

    async def test_actor_and_company_never_come_from_the_client(self) -> None:
        w = await self.world()
        forged = {"display_name": "X", "actor_user_id": w["rival"]["id"], "employer_id": w["rival_c"], "action": "NOPE"}
        await self.ok(w["owner"], "PATCH", f"/employments/{w['worker']['employment']}", forged)
        entry = (await self.raw(w, "EMPLOYMENT_UPDATED"))[0]
        self.assertEqual((entry["actor_user_id"], entry["employer_id"]), (w["owner"]["id"], w["c"]))


class TamperingTests(CompanyCase):
    async def test_ids_of_another_company_never_work_through_your_own(self) -> None:
        w = await self.world()
        me, mine, theirs = w["rival"], w["rival_c"], w["c"]
        own_worker = w["rival_worker"]["employment"]
        before = await self.snapshot()
        whole = {"role": "manager", "department_id": None}
        for method, path, body in (
            ("PATCH", f"/employers/{mine}/departments/{w['sales']}", {"name": "Mine"}),
            ("DELETE", f"/employers/{mine}/departments/{w['sales']}", None),
            ("PATCH", f"/employers/{mine}/members/{w['manager_member']}", whole),
            ("DELETE", f"/employers/{mine}/members/{w['manager_member']}", None),
            ("POST", f"/employers/{mine}/members", {"employment_id": w["worker"]["employment"], **whole}),
            ("POST", f"/employers/{mine}/members", {"employment_id": own_worker, "role": "manager", "department_id": w["sales"]}),
            ("POST", f"/employers/{mine}/employees/onboard",
             {"email": "rival@example.com", "monthly_salary_amount_minor": 5, "department_id": w["sales"]}),
            ("POST", f"/employers/{mine}/invitations",
             {"email": "guest@example.com", "monthly_salary_amount_minor": 5, "department_id": w["sales"]}),
            ("POST", f"/employers/{mine}/invitations/{w['invitation']}/resend", None),
            ("POST", f"/employers/{mine}/invitations/{w['invitation']}/withdraw", None),
            ("PATCH", f"/employments/{own_worker}", {"department_id": w["sales"]}),
            ("POST", f"/employments/{w['worker']['employment']}/end", {}),
            ("PUT", f"/salary-profiles/{w['worker']['salary']}", {"monthly_salary_amount_minor": 5}),
            *((("POST", f"/ewa/employers/{mine}/requests/{w['worker_request']}/{a}", None)) for a in ("approve", "reject", "pay")),
        ):
            with self.subTest(call=f"{method} {path}"):
                self.assertEqual((await self.call(me, method, path, body)).status_code, 404)
        self.assertEqual(await self.snapshot(), before)
        logs = await self.ok(me, "GET", f"/admin/audit-logs?limit=500&employer_id={theirs}")
        self.assertEqual({row["employer_id"] for row in logs}, {mine})

    async def test_platform_admin_policy(self) -> None:
        """Unrestricted over company data except marking payments; personal finances have no endpoint for them either."""
        w = await self.world()
        admin = await self.register("platform@example.com")
        await self.set_role(admin, "super_admin")
        for path in ("", "/overview", "/departments", "/employees", "/members", "/activity"):
            await self.ok(admin, "GET", f"/employers/{w['c']}{path}")
        for path in ("/transactions", "/budgets", "/goals", "/planned-bills"):
            await self.ok(w["worker"], "GET", path)
            self.assertEqual(await self.ok(admin, "GET", path), [])
