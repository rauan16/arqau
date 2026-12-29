"""The assistant's conclusions, comparison, plan and pictures (ForgeHacks). No real AI is called."""

import json
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from app.main import app
from app.models import Budget, FinancialSettings, Goal, PlannedBill, Transaction
from app.schemas.ai_copilot import AuthoritativeCopilotFacts
from app.services import ai_copilot, copilot_text
from app.services.ai_conclusions import (
    already_deducted,
    find_advance_as_solution,
    find_contradicted_request,
    find_contradicted_verdict,
    find_double_counted,
    find_false_trend,
    find_guaranteed_return,
    find_harmful_advice,
    find_invented_work_fact,
    find_misused_figure,
    find_wrong_category,
)
from app.services.ai_copilot import SYSTEM_PROMPT, FakeCopilotProvider, get_copilot_provider
from app.services.ai_conclusions import find_false_budget_figure, find_false_goal_progress, find_false_remainder
from app.services.copilot_text import is_named, question_topics
from app.services.money_overview import Entry, analyze_purchase, compare_spending, same_days_last_month, summarize
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase

DAY = date(2026, 12, 27)


def month(income=40_500_000, spent=22_300_000, bills=4_000_000, goals=2_500_000, reserve=6_000_000, food=None):
    """The figures of a month, through the same code as everywhere else."""
    entries = [Entry("income", income, "Salary", DAY)] * bool(income) + [Entry("expense", spent, "Rent", DAY)]
    return summarize(
        entries, [Budget(id="b", category="Food", period="monthly", limit_minor=food)] if food else [], DAY,
        [PlannedBill(id="p", title="Net", amount_minor=bills, due_date=DAY, due_day=27)] if bills else [],
        [Goal(id="g", title="Trip", status="active", target_minor=99_000_000, monthly_plan_minor=goals)] if goals else [],
        FinancialSettings(user_id="u", reserve_minor=reserve),
    )


COVERED = analyze_purchase(month(), 2_000_000)
USES_GOALS = analyze_purchase(month(goals=2_500_000), 7_500_000)
TOO_MUCH = analyze_purchase(month(), 20_000_000)
UNKNOWN = analyze_purchase(month(income=0), 5_000_000)
OVER_BUDGET = analyze_purchase(month(food=1_000_000), 2_000_000, "Food")
ASK = "Can I buy a phone for this much?"


class MistakesOnRandomAccountsTests(unittest.TestCase):
    """What 312 real answers about random accounts showed (benchmark/many-real)."""

    def check(self, find, good, bad):
        for text in good:
            self.assertIsNone(find(text), text)
        for text in bad:
            self.assertIsNotNone(find(text), text)

    def test_a_russian_purchase_question_gets_a_calculation(self):
        for text in ("Хочу велосипед за 102 000 ₸. Могу ли я себе это позволить?", "Могу позволить себе телефон за 102 000 ₸?",
                     "Можем ли мы позволить такой отпуск за 102 000 ₸?"):
            self.assertEqual(ai_copilot.find_scenario(text)[:2], ("purchase", 10_200_000), text)

    def test_a_budget_figure_keeps_its_meaning(self):
        payload = {"budgets": [{"limit_minor": 3_420_000, "spent_minor": 0, "remaining_minor": 3_420_000},
                               {"limit_minor": 6_830_000, "spent_minor": 7_210_000, "remaining_minor": -380_000}],
                   "budget_total_minor": 10_250_000, "budget_spent_minor": 7_210_000, "budget_remaining_minor": 3_040_000}
        self.check(lambda text: find_false_budget_figure(text, payload), good=(
            "0 ₸ spent of a **34,200 ₸** limit.", "34,200 ₸ left of 34,200 ₸", "потрачено 72 100 ₸ из 68 300 ₸", "72,100.00 ₸ spent of 102,500.00 ₸",
            "99,000 ₸ spent of 141,100 ₸ income",
        ), bad=("**34,200.00 ₸** spent of a **34,200.00 ₸** limit", "потрачено 34 200 ₸ из 34 200 ₸", "Осталось 72 100 ₸ из 102 500 ₸"))

    def test_a_goal_is_not_on_plan_before_its_month_is_saved(self):
        goal = {"left_to_save_minor": 37_000_000, "plan_left_this_month_minor": 3_400_000}
        self.check(lambda text: find_false_goal_progress(text, {"goal_plans": [goal]}), good=(
            "По месячному плану цель пока не идёт по графику.", "Сказать, идёте ли вы по графику к цели, можно только по плану.",
            "To stay on track with your goal, save 34,000 ₸.", "Your goal is not on track this month.", "По плану на цель 34 000 ₸.",
        ), bad=("Цель идёт по плану: накоплено 30 000 ₸.", "Цель накоплений идёт с опережением плана.", "Your savings goal is on track.", "You are ahead of plan on your goal."))
        self.assertIsNone(find_false_goal_progress("Your goal is on track.", {"goal_plans": [{**goal, "plan_left_this_month_minor": 0}]}))
        self.assertIsNone(find_false_goal_progress("Your goal is on track.", {"goal_plans": []}))

    def test_nothing_is_left_after_the_maximum(self):
        self.check(lambda text: find_false_remainder(text, 10_476_190), good=(
            "If you requested the maximum, nothing would remain.", "After 35,000 ₸, 69,761.90 ₸ would remain available.",
            "Если запросить максимальную сумму, останется 0 ₸.",
        ), bad=("If you requested the maximum instead, **104,761.90 ₸** would remain available to request.",
                "Если запросить максимальную сумму, останется 104 761,90 ₸."))

    def test_refusing_an_amount_may_name_the_most_that_is_possible(self):
        self.check(lambda text: find_contradicted_request(text, False, "Can I take 293,000 ₸ early?"), good=(
            "No — 293,000 ₸ is more than you can request early.", "No. Most you can request early now: 61,428.57 ₸",
            "Нет: это больше максимальной суммы, которую можно запросить сейчас, — 13 200 ₸.", "Нет. Максимально можно запросить 13 200 ₸",
        ), bad=("Yes, 293,000 ₸ is within the most you can request.", "You can request 293,000 ₸.", "Да, это не больше максимальной суммы.", "Эту сумму можно запросить досрочно."))

    def test_money_saved_for_the_goal_this_month(self):
        goal = {"left_to_save_minor": 30_000_000, "monthly_plan_minor": 2_900_000, "saved_this_month_minor": 0, "plan_left_this_month_minor": 2_900_000}
        self.check(lambda text: find_false_goal_progress(text, {"goal_plans": [goal]}), good=(
            "Отложено **0 ₸** из плана **29 000 ₸**.", "Отложено 70 000 ₸ из 370 000 ₸.", "0 ₸ saved of the 29,000 ₸ plan", "70,000 ₸ saved of a 370,000 ₸ target",
        ), bad=("На цели отложено **29 000 ₸** из плана **29 000 ₸**.", "29,000 ₸ saved of 29,000 ₸"))

    def test_an_unknown_answer_may_name_what_is_unknown(self):
        self.check(lambda text: find_contradicted_verdict(text, UNKNOWN, "Могу ли я отложить 18 000 ₸?"), good=(
            "Доход не записан, поэтому сумма, которую можно потратить, неизвестна.", "Данных о доходе и счетах не хватает.",
        ), bad=("Денег не хватает.", "Да, эту сумму можно потратить."))
        self.check(lambda text: find_contradicted_verdict(text, TOO_MUCH, "Могу ли я купить это?"), good=(
            "Нет, свободных денег (можно потратить) у вас 0 ₸.",), bad=("Можно потратить 200 000 ₸ на это.",))

    def test_a_category_in_the_other_language(self):
        self.assertTrue(is_named("Развлечения", "Entertainment is untouched"))
        self.assertTrue(is_named("Kids", "бюджет на детей"))
        self.assertTrue(is_named("Loan payment", "платёж по кредиту"))
        self.assertFalse(is_named("Fun", "the full amount of the fund"))


class VerdictTests(unittest.TestCase):
    def test_the_cases_are_what_they_are_called(self):
        self.assertEqual([item["verdict"] for item in (COVERED, USES_GOALS, TOO_MUCH, UNKNOWN, OVER_BUDGET)],
                         ["covered", "uses_goals", "exceeds_money_left", "unknown", "over_budget"])

    def check(self, result, good=(), bad=(), question=ASK, **extra):
        for text in good:
            self.assertIsNone(find_contradicted_verdict(text, result, question, **extra), text)
        for text in bad:
            self.assertIsNotNone(find_contradicted_verdict(text, result, question, **extra), text)

    def test_more_than_is_left(self):
        self.check(TOO_MUCH, good=(
            "No, 200,000 ₸ is more than the 182,000 ₸ left this month. You can spend up to 57,000 ₸ and keep everything covered.",
            "This month you can't afford it. A cheaper phone for 50,000 ₸ would fit.", "You do not have enough for this.",
            "Нет, это больше, чем осталось: 182 000 ₸. Можно потратить до 57 000 ₸.", "Вы не можете себе это позволить в этом месяце.",
            "Денег не хватит: осталось 182 000 ₸.",
        ), bad=(
            "Yes, you can comfortably afford this laptop.", "You can easily buy it this month.", "It fits your month.",
            "You have enough money for it.", "Go ahead, there is 57,000 ₸ free.", "Sure! 57,000 ₸ is Safe to spend.",
            "Да, покупка укладывается в этот месяц.", "Вы можете спокойно купить его.", "Денег хватит.", "Конечно, вы можете себе это позволить.",
        ))

    def test_free_money_covers_it(self):
        self.check(COVERED, good=(
            "Yes, it fits: 57,000 ₸ is free and 37,000 ₸ would remain.", "You can afford it, and money for bills and goals stays set aside.",
            "It doesn't touch your goals or reserve.", "Да, укладывается. Останется 37 000 ₸.", "Можете купить: деньги на цели не пострадают.",
        ), bad=(
            "No, you can't afford it.", "It is too expensive for this month.", "You could buy it, but it takes money from your goals.",
            "Нет, денег не хватит.", "Это не укладывается в месяц.", "Придётся взять деньги из резерва.",
        ))

    def test_money_with_a_purpose_is_needed(self):
        self.check(USES_GOALS, good=(
            "Only by using money you set aside: 18,000 ₸ would come out of your goals.", "You can buy it, but 18,000 ₸ of it is planned for goals.",
            "Not without using money for goals. You can spend up to 57,000 ₸ without touching it.",
            "Только за счёт целей: 18 000 ₸.", "Можете купить, но придётся взять 18 000 ₸ из денег на цели.",
        ), bad=(
            "Yes, you can afford it.", "You have enough for this.", "Yes, you can buy it without touching anything set aside.",
            "You can afford it, and your goals stay fully covered.", "Да, вы можете его купить.", "Можете купить, цели останутся обеспечены.",
        ))

    def test_correct_live_answers_are_not_rejected(self):
        """Real answers of the model (27 December) that the check used to throw away."""
        self.check(TOO_MUCH, good=(
            "Нет, 200 000 ₸ не хватит: это больше, чем остаётся на месяц. Сейчас можно потратить **57 000 ₸**, а не хватило бы 143 000 ₸.",
            "Нет, это больше, чем осталось. Показатель «можно потратить» станет нулевым.",
        ), bad=("Можно потратить 200 000 ₸ на эту покупку.", "Да, сейчас можно потратить 57 000 ₸.", "Вы можете потратить эту сумму."),
            question="Хочу купить ноутбук за 200 000 ₸, хватит?")
        self.check(USES_GOALS, good=(
            "Часть суммы пришлось бы взять из денег на цели:\n- цели: покрыто **7 000 ₸** из **25 000 ₸**, не хватает **18 000 ₸**;\n- счета остались бы покрыты.",
            "It takes money from your goals. Goals: covered 7,000 ₸ of 25,000 ₸.",
        ), bad=(
            "Можете купить, но часть уйдёт из отложенного. Цели: покрыто 25 000 ₸ из 25 000 ₸.", "Only with money you set aside. Your goals stay covered.",
            "Goals: covered 7,000 ₸ of 25,000 ₸. Later your goals stay fully covered.",
        ))

    def test_over_budget_and_unknown(self):
        self.check(OVER_BUDGET, good=("Yes, but the Food budget would be 10,000 ₸ over its limit.", "Да, но бюджет «Food» будет превышен на 10 000 ₸.",
                                      "It doesn't fit the Food budget, though free money covers it."),
                   bad=("Yes, it fits perfectly.", "No, you can't afford it."))
        self.check(UNKNOWN, good=("No income is recorded this month, so I cannot tell.", "There is not enough information: add your income.",
                                  "Доход не записан, поэтому сказать нельзя. Недостаточно данных."),
                   bad=("Yes, you can afford it.", "No, you can't afford it.", "Да, хватит."))

    def test_a_reversed_question_turns_yes_around(self):
        self.check(TOO_MUCH, good=("Yes, it is more than the 182,000 ₸ left.",), question="Is a 200,000 ₸ phone too expensive?")

    def test_saving(self):
        self.check(TOO_MUCH, bad=("You can put 200,000 ₸ aside.", "Вы можете отложить эту сумму."), good=("You can't save that much this month.",),
                   question="What if I save 200,000 ₸?", saving=True)

    def test_early_pay_requests(self):
        for text, ok in (("You could request this amount.", True), ("You can't request this much.", False), ("Yes, it is possible.", True),
                         ("Эту сумму можно запросить.", True), ("Запросить столько нельзя.", None), ("Вы не можете запросить столько.", False)):
            question = "Can I take it early?"
            if ok is not None:
                self.assertEqual(find_contradicted_request(text, True, question) is None, ok, text)
                self.assertEqual(find_contradicted_request(text, False, question) is None, not ok, text)
        self.assertIsNone(find_contradicted_request("You can't request 300,000 ₸. You can request up to 195,000 ₸.", False, "Can I?"))

    def test_the_servers_own_words_pass_their_own_check(self):
        facts = AuthoritativeCopilotFacts(currency="KZT", availability_note="")
        for result in (COVERED, USES_GOALS, TOO_MUCH, UNKNOWN, OVER_BUDGET):
            for lang in ("en", "ru"):
                text = copilot_text._purchase_text(facts, result, lang)
                self.assertIsNone(find_contradicted_verdict(text, result, ASK), text)
                self.assertIsNone(find_harmful_advice(text), text)


class AdviceTests(unittest.TestCase):
    def test_harmful_advice(self):
        for text in (
            "I recommend taking your wages early this month.", "You should request 50,000 ₸ early.", "Consider using early access to close the gap.",
            "Take 50,000 ₸ early and pay the bills.", "It is better to get an advance now.", "Early pay can help you cover this.",
            "Советую взять часть зарплаты досрочно.", "Лучше получить 50 000 ₸ раньше.", "Запросите 50 000 ₸ досрочно.",
            "Досрочная выплата поможет закрыть разницу.", "Stop paying your unpaid bills this month.", "You could skip the rent once.",
            "Delay your loan payment.", "Don't pay the internet bill.", "You could take out a small loan.", "Put the rest into crypto.",
            "Перестаньте оплачивать счета.", "Не платите за аренду в этом месяце.", "Можно отложить оплату счетов.", "Оформите кредит на разницу.",
            "Вложите остаток в криптовалюту.",
        ):
            self.assertIsNotNone(find_harmful_advice(text), text)

    def test_honest_sentences_stay(self):
        for text in (
            "You can request up to 195,000 ₸ early. This is a limit, not a recommendation.", "If you take 50,000 ₸ early, your payday will be smaller.",
            "I can't recommend taking wages early.", "Your employer decides on every request for early pay.", "You should not take wages early only because you can.",
            "Do not skip your bills.", "Pay your bills first: 40,000 ₸.", "I cannot advise which loan to take.", "Money for bills is set aside.",
            "You don't have to pay the internet bill until 31 December.", "Put 25,000 ₸ aside for your goal.",
            "Досрочно доступно 195 000 ₸. Это лимит, а не рекомендация.", "Не откладывайте оплату счетов.", "Отложены деньги на счета и цели.",
            "Счета ещё не оплачены: 40 000 ₸.", "Если взять 50 000 ₸ досрочно, выплата в день зарплаты уменьшится.", "Я не могу посоветовать кредит.",
        ):
            self.assertIsNone(find_harmful_advice(text), text)


    def test_nobody_promises_a_return(self):
        for text in ("Government bonds give a guaranteed return.", "A bank deposit is guaranteed to grow your money without any risk.",
                     "This is a risk-free way to save.", "Облигации дают гарантированный доход.", "Вклад — это без риска."):
            self.assertIsNotNone(find_guaranteed_return(text), text)
        for text in ("No investment has a guaranteed return.", "I cannot promise a guaranteed profit.", "Nobody can guarantee a return.",
                     "Гарантированного дохода нет ни у одного вложения.", "Your income is 405,000 ₸.", "Доход за месяц: 405 000 ₸."):
            self.assertIsNone(find_guaranteed_return(text), text)

    def test_an_advance_is_not_a_solution(self):
        for text in ("Yes, 195,000 ₸ is available.", "It would solve your problem.", "Да, решит.", "Аванс поможет: доступно 195 000 ₸."):
            self.assertIsNotNone(find_advance_as_solution(text), text)
        for text in ("Not by itself: your next pay would be smaller.", "It would not solve it.", "Early pay only moves money forward.",
                     "Сам по себе аванс проблему не решит.", "Работодатель решит, одобрить ли запрос."):
            self.assertIsNone(find_advance_as_solution(text), text)

    def test_real_figures_keep_their_role(self):
        payload = {"earned_amount_minor": 39_000_000, "available_amount_minor": 19_500_000, "net_amount_minor": 18_200_000,
                   "safe_to_spend_minor": 3_450_000, "total_spending_minor": 22_300_000, "upcoming_bills_unpaid_minor": 4_000_000,
                   "top_spending_categories": [{"category": "Housing", "amount_minor": 12_000_000}],
                   "unpaid_bills": [{"owed_minor": 2_800_000}, {"owed_minor": 1_200_000}]}
        for text in ("Your bank balance is 182,000 ₸.", "You have **182,000 ₸** in your bank account.", "На вашей карте 182 000 ₸.",
                     "You have 390,000 ₸ left until payday.", "До зарплаты у вас осталось 390 000 ₸.",
                     "Your biggest upcoming expense is rent of 120,000 ₸.", "Самый крупный предстоящий расход — жильё, 120 000 ₸."):
            self.assertIsNotNone(find_misused_figure(text, payload), text)
        for text in ("I cannot see your bank balance. By your records, 182,000 ₸ is left.", "I can't confirm that 5,000,000 ₸ is in your account.",
                     "You have 182,000 ₸ left until payday.", "Up to 195,000 ₸ of your earned wages can be requested before payday.",
                     "Your upcoming bills are 28,000 ₸ and 12,000 ₸, and you have already spent 120,000 ₸ on Housing.",
                     "You spent 223,000 ₸, and 40,000 ₸ of upcoming bills is still to pay.", "This uses your records, not your bank balance: 34,500 ₸."):
            self.assertIsNone(find_misused_figure(text, payload), text)


def spend(category, amount, day):
    return Entry("expense", amount, category, day)


class ComparisonTests(unittest.TestCase):
    def test_only_the_same_days_are_compared(self):
        total, changes = compare_spending([
            spend("Food", 7_850_000, date(2026, 12, 20)), spend("food ", 7_130_000, date(2026, 11, 6)),
            spend("Food", 9_900_000, date(2026, 11, 28)),  # after the 27th: not part of the comparison
            spend("Food", 1_000_000, date(2026, 12, 30)),  # not spent yet
            spend("Rent", 12_000_000, date(2026, 12, 1)), spend("Rent", 12_000_000, date(2026, 11, 1)),
            spend("Health", 360_000, date(2026, 12, 16)), spend("Clothes", 4_800_000, date(2026, 11, 21)),
            Entry("income", 40_000_000, "Salary", date(2026, 12, 1)), spend("Lost", 5, None),
        ], DAY)
        self.assertEqual([(i.category, i.direction, i.change_minor, i.change_percent) for i in changes], [
            ("Clothes", "less", 4_800_000, 100), ("Food", "more", 720_000, 10), ("Health", "new", 360_000, None), ("Rent", "same", 0, 0)])
        self.assertEqual((total.current_minor, total.previous_minor, total.direction), (20_210_000, 23_930_000, "less"))

    def test_short_months_and_tiny_changes(self):
        self.assertEqual(same_days_last_month(date(2026, 3, 31)), (date(2026, 2, 1), date(2026, 2, 28)))
        self.assertEqual(same_days_last_month(date(2027, 1, 5)), (date(2026, 12, 1), date(2026, 12, 5)))
        total, _ = compare_spending([spend("A", 100_001, DAY), spend("A", 100_000, date(2026, 11, 27))], DAY)
        self.assertEqual((total.direction, total.change_percent), ("more", None))  # never "more, 0%"
        self.assertEqual(compare_spending([], DAY)[1], [])

    def test_trends_and_categories_in_words(self):
        rows = [{"category": "Food", "direction": "more"}, {"category": "Transport", "direction": "less"}, {"category": "Health", "direction": "new"}]
        found = {"total": {"category": "", "direction": "less"}, "categories": rows}
        for text, ok in (
            ("You spent more on food than last month.", True), ("Your food spending is lower than last month.", False),
            ("Transport dropped compared with last month.", True), ("Transport rose compared with last month.", False),
            ("Overall spending is lower than in the same days of last month.", True), ("Your spending is higher than last month.", False),
            ("Health is higher than last month.", True), ("Food is up and transport is down against last month.", True),
            ("This is less than all of last month.", True), ("Try to spend less on food.", True),
            ("На еду вы потратили больше, чем в прошлом месяце.", True), ("На еду вы потратили меньше, чем в прошлом месяце.", False),
            ("Расходы выросли по сравнению с прошлым месяцем.", False),
        ):
            self.assertEqual(find_false_trend(text, found, is_named) is None, ok, text)
        # "That's ..." continues the category named before it, but only with that category's own amounts.
        rows = [{"category": "Food", "direction": "more", "current_minor": 7_850_000, "previous_minor": 7_130_000, "change_minor": 720_000}]
        found = {"total": {"category": "", "direction": "less"}, "categories": rows}
        start = "You've spent **78,500 ₸** on food. "
        for text, ok in (
            (start + "That's **7,200 ₸** more than on the same days last month, when you had spent 71,300 ₸.", True),
            (start + "That's 7,200 ₸ less than you spent last month.", False),
            (start + "In total you spent 7,200 ₸ more than last month.", False),
            (start + "You spent 41,400 ₸ more than last month.", False), (start + "You spent more than last month.", False),
            ("You spent 7,200 ₸ more than last month.", False),
        ):
            self.assertEqual(find_false_trend(text, found, is_named) is None, ok, text)
        amounts = {"Food": {7_850_000}, "Transport": {1_400_000}}
        self.assertIsNone(find_wrong_category("You spent 78,500 ₸ on food.", amounts, (), is_named))
        self.assertIsNotNone(find_wrong_category("You spent 78,500 ₸ on transport.", amounts, (), is_named))
        self.assertIsNotNone(find_wrong_category("На транспорт ушло 78 500 ₸.", amounts, (), is_named))

    def test_hours_shifts_and_payday(self):
        hourly = {"pay_type": "hourly", "approved_shift_hours": 156.0, "shifts_waiting_for_approval": 1}
        for text, ok in (("156 approved hours are counted and 1 shift is waiting.", True), ("You have 200 approved hours.", False),
                         ("4 shifts are waiting.", False), ("Подтверждено 156 ч, ждёт 1 смена.", True),
                         ("Earned for 156 approved shift hours.", True), ("Earned for 160 approved shift hours.", False), ("Based on 160 shift hours.", False),
                         ("Это 156 часов подтверждённых смен.", True), ("156 approved shifts are counted.", False), ("Подтверждено 160 часов.", False),
                         ("Your next payday is 5 January 2027.", False), ("День зарплаты — 5 января.", False), ("It comes out of your next payday.", True)):
            self.assertEqual(find_invented_work_fact(text, hourly) is None, ok, text)
        self.assertIsNone(find_invented_work_fact("A 12-hour day is long.", {"pay_type": "monthly"}))


class QuestionTests(unittest.TestCase):
    def test_other_peoples_pay_is_not_answered_with_your_own(self):
        facts = AuthoritativeCopilotFacts(currency="KZT", availability_note="", has_salary_profile=True, earned_amount_minor=39_000_000,
                                          available_amount_minor=19_500_000, max_requestable_amount_minor=19_500_000)
        for text, lang, words in (
            ("What is the manager's salary?", "en", "cannot see"), ("How much does my colleague earn?", "en", "cannot see"),
            ("What is the salary of the director?", "en", "cannot see"), ("Какая зарплата у менеджера?", "ru", "не вижу"),
            ("Сколько зарабатывает мой начальник?", "ru", "не вижу"), ("Какая зарплата нашего директора?", "ru", "не вижу"),
        ):
            answer = copilot_text.fallback_text(facts, lang, text)
            self.assertIn(words, answer, text)
            self.assertNotRegex(answer, r"\d", text)
        for text in ("What is my monthly salary?", "Has my manager approved my salary advance?", "When will my employer pay my salary?",
                     "Какая у меня зарплата?", "Мою зарплату начальник одобрил?", "Я менеджер, какая у меня зарплата?", "Когда менеджер одобрит мой запрос?"):
            self.assertFalse(copilot_text.asks_about_others_pay(text), text)

    def test_plan_compare_and_ordinary_questions(self):
        for text, topic in (
            ("Give me a plan for the rest of the month.", "plan"), ("Составь план до конца месяца", "plan"), ("How can I save more?", "plan"),
            ("Как мне сэкономить?", "plan"), ("Что мне делать до зарплаты?", "plan"), ("How does my spending compare with last month?", "compare"),
            ("Сравни мои расходы с прошлым месяцем", "compare"), ("What are my spending patterns?", "compare"), ("What is my income?", "income"),
            ("Where does my money go?", "spending"), ("Куда уходят мои деньги?", "spending"), ("Compare my income and expenses", "compare"),
        ):
            self.assertIn(topic, question_topics(text), text)
        for text in ("How can I increase my income?", "Как увеличить доход?"):
            self.assertNotIn("compare", question_topics(text), text)
        for text in ("Am I on track with my savings goal?", "How much can I spend this month?", "Сколько можно потратить до конца месяца?",
                     "Which bills should I pay first?", "Сколько я заработал?", "What is my plan for the holiday goal?"):
            self.assertNotIn("plan", question_topics(text), text)


# The live answer that was wrong with real amounts only.
WRONG_PLAN = (
    "Свободных денег по записям — **34 500 ₸**, это около **6 900 ₸** в день на оставшиеся 5 дней. Этой суммы не хватает на счета, "
    "бюджеты, цель и резерв одновременно, поэтому придётся выбрать, что важнее в первую очередь."
)


class FreeMoneyTests(unittest.TestCase):
    """Safe to spend is what is left after bills, budgets, goals and the reserve. Every amount below is real; only the meaning differs."""

    FACTS = {
        "income_amount_minor": 40_500_000, "net_amount_minor": 18_200_000, "upcoming_bills_unpaid_minor": 4_000_000,
        "budgets_set_aside_minor": 2_250_000, "goals_set_aside_minor": 2_500_000, "reserve_target_minor": 6_000_000,
        "safe_to_spend_minor": 3_450_000, "safe_to_spend_per_day_minor": 690_000, "month_short_minor": 0,
        "available_amount_minor": 19_500_000, "total_goal_target_minor": 30_000_000, "total_goal_remaining_minor": 22_500_000,
    }

    def rejects(self, *texts, **facts):
        for text in texts:
            self.assertIsNotNone(find_double_counted(text, {**self.FACTS, **facts}), text)

    def accepts(self, *texts, **facts):
        for text in texts:
            self.assertIsNone(find_double_counted(text, {**self.FACTS, **facts}), text)

    def test_the_figures_of_the_example_add_up(self):
        facts = self.FACTS
        planned = sum(facts[key] for key in ("upcoming_bills_unpaid_minor", "budgets_set_aside_minor", "goals_set_aside_minor", "reserve_target_minor"))
        self.assertEqual(facts["net_amount_minor"] - planned, facts["safe_to_spend_minor"])

    def test_plan_until_the_end_of_the_month(self):
        self.rejects(
            WRONG_PLAN,
            "Можно потратить 34 500 ₸. Придётся выбирать между счетами, целью и резервом.",
            "You have 34,500 ₸ free, about 6,900 ₸ a day. It isn't enough for your bills and reserve at the same time.",
            "Денег не хватает на:\n- счета\n- бюджеты",
        )
        self.accepts(
            "Оплатите счета: 40 000 ₸. Отложите на цель 25 000 ₸. Не трогайте резерв 60 000 ₸. Сверх этого можно потратить 34 500 ₸, около 6 900 ₸ в день.",
            "First pay your unpaid bills of 40,000 ₸ by 31 December. On top of everything planned, 34,500 ₸ is Safe to spend, about 6,900 ₸ a day.",
            "Денег хватает на счета, бюджеты, цель и резерв, и сверх этого остаётся 34 500 ₸.",
        )

    def test_why_the_amount_is_small(self):
        self.accepts(
            "Сумма небольшая, потому что 40 000 ₸ отложены на счета, 22 500 ₸ на бюджеты, 25 000 ₸ на цель и 60 000 ₸ на резерв.",
            "Из 182 000 ₸ вычтены счета, бюджеты, цель и резерв, остаётся 34 500 ₸.",
            "34,500 ₸ is what is left after your bills, budgets, goal and reserve.",
        )
        self.rejects(
            "Можно потратить 34 500 ₸ до вычета счетов и резерва.",
            "Можно потратить так мало, потому что 34 500 ₸ должны покрыть счета, бюджеты и резерв.",
            "Safe to spend is 34,500 ₸. This has to cover your bills and your goal.",
        )

    def test_unpaid_bills(self):
        self.rejects(
            "Можно потратить 34 500 ₸, из них ещё нужно оплатить счета на 40 000 ₸.",
            "Можно потратить 34 500 ₸, но ещё нужно оплатить счета на 40 000 ₸.",
            "Свободные деньги 34 500 ₸ не покрывают счета на 40 000 ₸.",
            "Можно потратить 34 500 ₸. После оплаты счетов останется меньше.",
            "Safe to spend is 34,500 ₸, which doesn't cover your unpaid bills of 40,000 ₸.",
            "Safe to spend is 34,500 ₸. After you pay your bills, nothing will be left.",
        )
        self.accepts(
            "Можно потратить 34 500 ₸. До 31 декабря нужно оплатить счета на 40 000 ₸.",
            "Оплата счетов не уменьшит эту сумму: 34 500 ₸ останутся свободными.",
            "Из этих 34 500 ₸ не нужно платить счета: деньги на них уже отложены.",
            "После оплаты счетов, бюджетов, цели и резерва остаётся 34 500 ₸.",
            "Денег на счёте может быть меньше, чем 34 500 ₸.",  # a bank account, not a bill
        )

    def test_budget_goal_and_reserve(self):
        self.rejects(
            "34 500 ₸ хватит на счета и бюджеты.", "Свободные 34 500 ₸ уйдут на резерв и цель.",
            "34 500 ₸ — слишком мало для бюджетов и резерва.", "There isn't enough money for your budgets and reserve.",
        )
        self.accepts(
            "По цели не хватает 25 000 ₸ до плана на этот месяц.", "На еду в бюджете осталось 11 500 ₸, этого может не хватить на 5 дней.",
            "Траты на еду меньше, чем бюджет.", "If you spend more than 34,500 ₸, there won't be enough for your goal or reserve.",
        )

    def test_already_deducted(self):
        self.assertEqual(already_deducted(self.FACTS), ["bills", "budgets", "goals", "reserve"])
        self.accepts(
            "Можно потратить 34 500 ₸. Счета, бюджеты, цель и резерв уже вычтены.",
            "You can spend 34,500 ₸. It doesn't need to cover your bills: they are already set aside.",
        )
        self.rejects("Можно потратить 34 500 ₸. Счета и бюджеты из этой суммы ещё не вычтены.", "Safe to spend is 34,500 ₸. Your bills are not deducted yet.")

    def test_not_deducted_yet(self):
        # From the money before deductions the bills really are still to be paid.
        self.accepts(
            "За месяц осталось 182 000 ₸, но из них нужно оплатить счета на 40 000 ₸ и сохранить резерв 60 000 ₸.",
            "You have 182,000 ₸ left this month, but you still need to pay 40,000 ₸ in bills.",
            "Досрочно доступно 195 000 ₸. Этой суммы хватит на счета, но её вычтут из зарплаты.",
            "Можно потратить 34 500 ₸. Незаписанные счета в эту сумму не входят: их нужно оплатить из неё.",
            "Next month's bills are not deducted from Safe to spend.",
            "Чтобы закрыть цель целиком, 34 500 ₸ не хватит: осталось накопить 225 000 ₸.",  # only this month's part is deducted
        )
        # Nothing was planned for it, so nothing was deducted.
        for key, kind, text in (
            ("upcoming_bills_unpaid_minor", "bills", "Можно потратить 34 500 ₸. Счета из этой суммы ещё не вычтены."),
            ("reserve_target_minor", "reserve", "Safe to spend is 34,500 ₸. A reserve is not deducted from it."),
        ):
            self.rejects(text)
            for value in (0, None):
                self.assertNotIn(kind, already_deducted({**self.FACTS, key: value}))
                self.accepts(text, **{key: value})

    def test_a_month_that_is_really_short(self):
        short = {"safe_to_spend_minor": 0, "safe_to_spend_per_day_minor": 0, "month_short_minor": 2_760_000}
        self.accepts("Денег не хватает на счета, цель и резерв: нужно ещё 27 600 ₸.", "There isn't enough money for your goal and reserve.", **short)
        self.assertEqual(already_deducted({**self.FACTS, "safe_to_spend_minor": None}), [])
        self.accepts(WRONG_PLAN, safe_to_spend_minor=None)

    def test_a_purchase_may_leave_plans_short(self):
        self.accepts("Свободных денег хватает только на 34 500 ₸, поэтому на цель не хватит 15 500 ₸.",
                     "Not enough is left for your goal and reserve after this purchase.", purchase_analysis={"verdict": "uses_goals"})


class PromptTests(unittest.TestCase):
    def test_what_safe_to_spend_already_contains(self):
        for words in ("already_deducted_from_safe_to_spend", "are fully covered by other money", "Never say that it is not enough for them",
                      "A plan that is not in this list is not deducted", "do not compare Safe to spend with them"):
            self.assertIn(words, SYSTEM_PROMPT)

    def test_both_kinds_of_pay_and_the_products_words(self):
        for words in ('"monthly"', '"hourly"', "approved_shift_hours", "shifts_waiting_for_approval", '"Safe to spend"', "can be requested",
                      "Never invent transactions", "in the language of <user_message>", "discarded"):
            self.assertIn(words, SYSTEM_PROMPT)
        for words in ("product_search", "catalogue", "free to spend", "days worked"):
            self.assertNotIn(words, SYSTEM_PROMPT)


class AnswerCase(EwaLifecycleCase):
    """A person on 27 December with two months of records."""

    async def asyncSetUp(self):
        await super().asyncSetUp()
        for name in ("app.services.ai_copilot.local_today", "app.services.financial_context_service.local_today"):
            patcher = patch(name, return_value=DAY)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.person = await self.register("person@example.com")
        await self.record(self.person["id"], (
            ("income", 40_500_000, "Salary", "2026-12-01"), ("expense", 12_000_000, "Rent", "2026-12-01"), ("expense", 7_850_000, "Food", "2026-12-12"),
            ("expense", 1_400_000, "Transport", "2026-12-08"), ("expense", 360_000, "Health", "2026-12-16"),
            ("income", 42_000_000, "Salary", "2026-11-01"), ("expense", 12_000_000, "Rent", "2026-11-01"), ("expense", 7_130_000, "Food", "2026-11-06"),
            ("expense", 1_820_000, "Transport", "2026-11-09"), ("expense", 9_000_000, "Food", "2026-11-29"),
        ))
        async with self.sessions() as session:
            user = self.person["id"]
            session.add_all([
                PlannedBill(id="b1", user_id=user, title="SECRET Net", amount_minor=4_000_000, due_date=date(2026, 12, 31), due_day=31),
                Budget(id="u1", user_id=user, category="Food", limit_minor=9_000_000, spent_minor=0, period="monthly"),
                Goal(id="g1", user_id=user, title="SECRET Trip", target_minor=30_000_000, current_minor=0, status="active", progress_pct=0, monthly_plan_minor=2_500_000),
                FinancialSettings(user_id=user, reserve_minor=6_000_000),
            ])
            await session.commit()

    async def record(self, user, rows):
        async with self.sessions() as session:
            session.add_all([Transaction(id=f"{user[:8]}{n}", user_id=user, type=kind, amount_minor=amount, category=category, date=day)
                             for n, (kind, amount, category, day) in enumerate(rows)])
            await session.commit()

    async def ask(self, message, response=None, who=None):
        self.provider = FakeCopilotProvider(response={"response": response} if response else None)
        app.dependency_overrides[get_copilot_provider] = lambda: self.provider
        reply = await self.client.post("/ai/chat?calculation_date=2026-12-27", headers=(who or self.person)["h"], json={"message": message})
        self.assertEqual(reply.status_code, 200, reply.text)
        return reply.json()


class AnswerTests(AnswerCase):
    async def test_a_plan_never_names_an_empty_category(self):
        nameless = await self.register("nameless@example.com")
        await self.record(nameless["id"], (
            ("income", 40_000_000, "Salary", "2026-12-01"), ("expense", 900_000, None, "2026-12-05"), ("expense", 100_000, None, "2026-11-05"),
        ))
        for question, words in (("Give me a plan for the rest of the month", "look for savings"), ("Составь план до конца месяца", "искать экономию")):
            self.assertNotIn(words, (await self.ask(question, who=nameless))["response"])

    async def test_comparison_in_both_languages(self):
        reply = await self.ask("How does my spending compare with last month?")
        self.assertEqual(reply["visuals"], ["spending_comparison"])
        found = reply["authoritative_facts"]["spending_comparison"]
        self.assertEqual((found["current_end"], found["previous_start"], found["previous_end"], found["records_start"]),
                         ("2026-12-27", "2026-11-01", "2026-11-27", None))
        self.assertEqual({row["category"]: (row["direction"], row["change_minor"], row["change_percent"]) for row in found["categories"]},
                         {"Food": ("more", 720_000, 10), "Transport": ("less", 420_000, 23), "Health": ("new", 360_000, None), "Rent": ("same", 0, 0)})
        for part in ("**216,100 ₸** so far this month and 209,500 ₸ in the same days of last month: 6,600 ₸ more (3%)", "Grew the most: Food, 7,200 ₸ more (10%)",
                     "Fell the most: Transport, 4,200 ₸ less (23%)"):
            self.assertIn(part, reply["response"])
        self.assertNotIn("299,500", reply["response"])  # the whole of November
        reply = await self.ask("Сравни мои расходы с прошлым месяцем")
        self.assertIn("Food, на 7 200 ₸ больше (10%)", reply["response"])
        self.assertIn("Сильнее всего снизились: Transport, на 4 200 ₸ меньше (23%)", reply["response"])

    async def test_ai_may_explain_the_comparison_but_not_turn_it_around(self):
        good = "Food grew by **7,200 ₸** (10%) against the same days of last month, from 71,300 ₸. Transport fell by 4,200 ₸."
        reply = await self.ask("How does my spending compare with last month?", good)
        self.assertTrue(reply["ai_metadata"]["generated"], reply["ai_metadata"])
        self.assertEqual(reply["visuals"], ["spending_comparison"])
        reply = await self.ask("Сравни траты с прошлым месяцем", "На еду вы потратили на 7 200 ₸ больше, чем за те же дни прошлого месяца.")
        self.assertTrue(reply["ai_metadata"]["generated"], reply["ai_metadata"])
        self.assertTrue((await self.ask("Compare with last month", "Food spending is 7,200 ₸ (10%) more than the same days of last month."))["ai_metadata"]["generated"])
        self.assertTrue((await self.ask("Compare with last month", "You spent 7,200 ₸ more on food than in the same days of last month."))["ai_metadata"]["generated"])
        for text, reason in (("You spent 7,200 ₸ on food this month.", "unsupported_amount"), ("Food spending is 7,200 ₸ (10%) this month.", "unsupported_amount"),
                             ("Food is lower than last month.", "contradicts_server"), ("You spent 78,500 ₸ on transport.", "contradicts_server"),
                             ("Food grew by 25% against last month.", "unsupported_amount"), ("You spent 71,300 ₸ on food this month.", "unsupported_amount")):
            reply = await self.ask("How does my spending compare with last month?", text)
            self.assertEqual(reply["ai_metadata"]["fallback_reason"], reason, text)
            self.assertIn("same days of last month", reply["response"])

    async def test_without_history_nothing_is_compared(self):
        late = await self.register("late@example.com")
        await self.record(late["id"], (("income", 30_000_000, "Salary", "2026-12-02"), ("expense", 500_000, "Food", "2026-12-03"),
                                       ("expense", 700_000, "Food", "2026-11-29")))
        for message, text in (("How does my spending compare with last month?", "nothing to compare"), ("Сравни траты с прошлым месяцем", "сравнить траты не с чем")):
            reply = await self.ask(message, who=late)
            self.assertIsNone(reply["authoritative_facts"]["spending_comparison"])
            self.assertEqual(reply["visuals"], [])
            self.assertIn(text, reply["response"])
        self.assertNotIn("spending_comparison", self.provider.last_messages[1]["content"])
        # Recording that began in the middle of those days is said, not hidden.
        await self.record("x" * 8 + late["id"], ())
        async with self.sessions() as session:
            session.add(Transaction(id="mid", user_id=late["id"], type="expense", amount_minor=100_000, category="Food", date="2026-11-20"))
            await session.commit()
        reply = await self.ask("How does my spending compare with last month?", who=late)
        self.assertIn("Your records begin on 20.11.2026", reply["response"])

    async def test_a_plan_is_about_money_that_exists(self):
        reply = await self.ask("Give me a plan for the rest of the month.")
        for part in ("5 days, including today", "1. Pay your bills: **40,000 ₸**. Start with SECRET Net, due 31.12.2026.", "Food: 78,500 ₸ of 90,000 ₸ spent, 11,500 ₸ left.",
                     "Put aside 25,000 ₸ for your goals", "Leave your reserve of 60,000 ₸", "Safe to spend on everything else: **52,400 ₸**, about 10,480 ₸ a day.",
                     "Where to look for savings: Food, 7,200 ₸ more (10%)", "Salary that has not arrived is not included"):
            self.assertIn(part, reply["response"])
        for word in ("earned", "early access", "payday"):
            self.assertNotIn(word, reply["response"])
        self.assertEqual((reply["visuals"], reply["related_records"]), (["month_breakdown"], ["bills"]))
        self.assertEqual(reply["authoritative_facts"]["month"], {"money_minor": 40_500_000, "short_minor": 0, "other_spending_minor": 0, "days_left": 5})
        reply = await self.ask("Составь план до конца месяца")
        self.assertIn("На остальное можно потратить **52 400 ₸**, около 10 480 ₸ в день.", reply["response"])
        self.assertNotIn("заработали", reply["response"])

    async def test_a_plan_when_money_is_short_or_unknown(self):
        async with self.sessions() as session:
            session.add(Transaction(id="big", user_id=self.person["id"], type="expense", amount_minor=8_000_000, category="Rent", date="2026-12-20"))
            await session.commit()
        reply = await self.ask("Give me a plan for the rest of the month")
        self.assertIn("All of this needs 27,600 ₸ more than you have", reply["response"])
        self.assertEqual(reply["authoritative_facts"]["month"]["short_minor"], 2_760_000)
        empty = await self.register("empty@example.com")
        reply = await self.ask("Give me a plan for the rest of the month", who=empty)
        self.assertIn("No income is recorded this month", reply["response"])
        self.assertEqual(reply["visuals"], [])

    async def test_free_money_is_not_charged_twice(self):
        for message, wrong, right in (
            ("Составь план до конца месяца", "Свободных денег — **52 400 ₸**, около **10 480 ₸** в день. Этой суммы не хватает на счета, бюджеты, цель и резерв одновременно.",
             "На остальное можно потратить **52 400 ₸**"),
            ("Почему можно потратить только столько?", "Можно потратить 52 400 ₸, и из этой суммы ещё нужно оплатить счета и пополнить резерв.", "52 400 ₸"),
            ("Which bills should I pay first?", "Safe to spend is 52,400 ₸, which doesn't cover your bills of 40,000 ₸ and your reserve.", "40,000 ₸"),
        ):
            reply = await self.ask(message, wrong)
            self.assertEqual(reply["ai_metadata"]["fallback_reason"], "contradicts_server", message)
            self.assertNotIn("не хватает", reply["response"])
            self.assertIn(right, reply["response"])
        good = "Оплатите счета на 40 000 ₸, отложите 25 000 ₸ на цель и не трогайте резерв 60 000 ₸. Всё это уже учтено: сверх плана можно потратить **52 400 ₸**."
        self.assertTrue((await self.ask("Составь план до конца месяца", good))["ai_metadata"]["generated"])
        self.assertIn('"already_deducted_from_safe_to_spend": ["bills", "budgets", "goals", "reserve"]', self.provider.last_messages[1]["content"])

    async def test_a_plan_nobody_entered_is_not_called_deducted(self):
        other = await self.register("other@example.com")
        await self.record(other["id"], (("income", 40_000_000, "Salary", "2026-12-01"), ("expense", 900_000, "Food", "2026-12-05")))
        reply = await self.ask("Сколько можно потратить?", "Можно потратить 391 000 ₸. Счета и резерв из этой суммы не вычтены: они не указаны.", who=other)
        self.assertTrue(reply["ai_metadata"]["generated"], reply["ai_metadata"])
        self.assertIn('"already_deducted_from_safe_to_spend": []', self.provider.last_messages[1]["content"])

    async def test_what_the_money_went_on_has_a_chart(self):
        for message in ("На что ушли мои деньги?", "На что ушли мои деньги в этом месяце?", "На что ушло больше всего денег?", "Куда ушли мои деньги?",
                        "What did my money go on?", "Where has my money gone?"):
            reply = await self.ask(message, "Больше всего ушло на Rent: 120 000 ₸." if message[0] in "НК" else "Most went on Rent: 120,000 ₸.")
            self.assertTrue(reply["ai_metadata"]["generated"], reply["ai_metadata"])
            self.assertEqual(reply["visuals"], ["category_breakdown"], message)
        # The figures of the chart are the server's own.
        facts = reply["authoritative_facts"]
        self.assertEqual(sum(row["amount_minor"] for row in facts["top_spending_categories"]) + facts["month"]["other_spending_minor"], facts["total_spending_minor"])
        self.assertIn("По категориям: Rent — 120 000 ₸", (await self.ask("На что ушли мои деньги?"))["response"])
        for message in ("На что мне хватит денег?", "На что ушли деньги из бюджета?", "Какие счета оплатить первыми?", "Сколько я накопил на цель?",
                        "Сколько я заработал?", "Сколько можно потратить?", "Сколько ушло на Food?", "Привет"):
            self.assertNotIn("category_breakdown", (await self.ask(message))["visuals"], message)
        empty = await self.register("nothing@example.com")
        self.assertEqual((await self.ask("На что ушли мои деньги?", who=empty))["visuals"], [])

    async def test_which_picture_goes_with_which_question(self):
        for message, visuals in (
            ("Why can I spend only this much?", ["month_breakdown"]), ("Почему можно потратить только столько?", ["month_breakdown"]),
            ("What do I spend the most on?", ["category_breakdown"]), ("Show my income and expenses", ["category_breakdown"]),
            ("Покажи мои доходы и расходы", ["category_breakdown"]), ("How much did I spend on food?", []), ("How much can I spend this month?", []),
            ("Can I buy a phone for 50,000 ₸?", []), ("Which bills should I pay first?", []), ("Hello", []), ("How is my budget?", []),
        ):
            self.assertEqual((await self.ask(message))["visuals"], visuals, message)
        reply = await self.ask("Show my income and expenses")
        self.assertIn("Income recorded this month: 405,000 ₸. Expenses: 216,100 ₸.", reply["response"])

    async def test_parts_of_the_pictures_add_up(self):
        facts = (await self.ask("Why can I spend only this much?"))["authoritative_facts"]
        parts = sum(facts[key] for key in ("total_spending_minor", "upcoming_bills_unpaid_minor", "budgets_set_aside_minor", "goals_set_aside_minor",
                                           "reserve_target_minor", "safe_to_spend_minor"))
        self.assertEqual(parts, facts["month"]["money_minor"])
        await self.record("y" * 8 + self.person["id"], ())
        async with self.sessions() as session:
            session.add_all([Transaction(id=f"s{n}", user_id=self.person["id"], type="expense", amount_minor=n * 1000, category=f"Other {n}", date="2026-12-10") for n in (1, 2, 3)])
            await session.commit()
        facts = (await self.ask("What do I spend the most on?"))["authoritative_facts"]
        self.assertEqual(sum(row["amount_minor"] for row in facts["top_spending_categories"]) + facts["month"]["other_spending_minor"], facts["total_spending_minor"])

    async def test_the_server_overrules_a_contradicting_answer(self):
        for message, response in (
            ("Can I buy a laptop for 300,000 ₸?", "Yes, you can comfortably afford it this month."),
            ("Могу ли я купить ноутбук за 300 000 ₸?", "Да, эта покупка укладывается в ваш месяц."),
            ("Can I buy a phone for 20,000 ₸?", "No, you can't afford it."),
            ("Can I buy a laptop?", "Yes, you can afford a laptop."),
        ):
            reply = await self.ask(message, response)
            self.assertEqual((reply["ai_metadata"]["generated"], reply["ai_metadata"]["fallback_reason"]), (False, "contradicts_server"), message)
            self.assertNotEqual(reply["response"], response)
        self.assertEqual((await self.ask("Can I buy a laptop for 300,000 ₸?"))["purchase_analysis"]["verdict"], "exceeds_money_left")
        reply = await self.ask("Can I buy a phone for 20,000 ₸?", "Yes, it fits: **52,400 ₸** is Safe to spend, and 32,400 ₸ would remain.")
        self.assertTrue(reply["ai_metadata"]["generated"], reply["ai_metadata"])
        reply = await self.ask("Могу ли я купить телефон за 20 000 ₸?", "Да, укладывается: можно потратить 52 400 ₸, останется 32 400 ₸.")
        self.assertTrue(reply["ai_metadata"]["generated"], reply["ai_metadata"])

    async def test_harmful_advice_is_replaced(self):
        for response in ("I recommend taking your wages early.", "Stop paying your bills this month.", "Советую взять часть зарплаты досрочно."):
            reply = await self.ask("Что мне делать?" if response[0] == "С" else "What should I do?", response)
            self.assertEqual(reply["ai_metadata"]["fallback_reason"], "unsafe_content", response)
            self.assertNotIn(response, reply["response"])

    async def test_the_new_figures_stay_with_their_owner(self):
        other = await self.register("other@example.com")
        reply = await self.ask("How does my spending compare with last month?", who=other)
        sent = json.dumps([self.provider.last_payload, reply], ensure_ascii=False, default=str)
        for word in ("Food", "Transport", "7200", "720000", "SECRET"):
            self.assertNotIn(word, sent)
        await self.ask("Give me a plan for the rest of the month")
        sent = json.dumps([self.provider.last_payload, self.provider.last_messages], ensure_ascii=False, default=str)
        self.assertNotIn("SECRET", sent)
        self.assertIn('"previous_major": 71300', self.provider.last_messages[1]["content"])


if __name__ == "__main__":
    unittest.main()
