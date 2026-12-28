"use client";

import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import { AuthHeader } from "@/components/app/auth/AuthFrame";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";

type Block = string | string[];

/**
 * Describes what the code does today. When data starts to be stored, sent or shown differently,
 * change this page in the same step. Nothing here is legal advice or a claim of compliance.
 */
export default function PrivacyPage() {
  const tx = useText();
  const { contactEmail, founder } = landingFacts;
  const sections: [id: string, title: string, blocks: Block[]][] = [
    ["who", tx("Who runs ARQAU", "Кто управляет ARQAU"), [
      tx(`ARQAU is an early version of a product for employees and employers in Kazakhstan. It is run by its founder, ${founder.name.en}.`,
        `ARQAU — ранняя версия продукта для сотрудников и работодателей Казахстана. Им управляет основатель: ${founder.name.ru}.`),
      tx("[To be added before real use: the legal name and address of the operator.]", "[Будет добавлено до реального использования: юридическое название и адрес оператора.]"),
    ]],
    ["early-access", tx("If you leave your email for Early Access", "Если вы оставили email для раннего доступа"), [
      tx("We save the address, the language of the page and the time. We use them only to contact you about access to ARQAU. The address is not sent to an advertising or mailing service, and no automatic email goes out.",
        "Мы сохраняем адрес, язык страницы и время. Используем их только для того, чтобы связаться с вами по поводу доступа к ARQAU. Адрес не передаётся рекламным или рассылочным сервисам, автоматические письма не отправляются."),
      tx("Write to us to be removed from the list. We delete the address by hand.", "Чтобы вас убрали из списка, напишите нам. Адрес мы удаляем вручную."),
    ]],
    ["collect", tx("What we collect and why", "Что мы собираем и зачем"), [
      [
        tx("Account: name, email and password, to sign you in. We also store your answers from the first steps, such as how often you are paid.", "Аккаунт: имя, email и пароль, чтобы вы могли войти. Также храним ваши ответы на первые вопросы, например как часто вам платят."),
        tx("Your money, as you enter it: income, expenses, budgets, bills, goals and a reserve. ARQAU uses them to calculate what is safe to spend. It is not connected to your bank.", "Ваши деньги, как вы их записали: доходы, расходы, бюджеты, счета, цели и резерв. По ним ARQAU считает, сколько можно потратить. К вашему банку он не подключён."),
        tx("Work: employer, department, employment dates, salary or hourly rate, shifts and employee number. The employer enters them. They are used to calculate earned pay.", "Работа: работодатель, отдел, даты работы, оклад или ставка за час, смены и табельный номер. Их вносит работодатель. По ним считается заработок."),
        tx("Early-pay requests: amount, reason, decision, who made it and when.", "Запросы на досрочную выплату: сумма, причина, решение, кто и когда его принял."),
        tx("Invitations: the email address and terms a company enters when it invites a person, even before that person has an account.", "Приглашения: email и условия, которые компания вносит, когда приглашает человека, даже если у него ещё нет аккаунта."),
        tx("A log of sign-ins and changes in a company, to show who did what. It can contain email addresses, salaries and amounts.", "Журнал входов и изменений в компании, чтобы было видно, кто что сделал. В нём могут быть email, зарплаты и суммы."),
        tx("Your internet address, kept in the server's memory for a short time to limit repeated attempts. Our hosting providers may keep their own technical logs.", "Ваш IP-адрес: он недолго хранится в памяти сервера, чтобы ограничивать повторные попытки. Хостинг-провайдеры могут вести собственные технические журналы."),
      ],
      tx("We do not use advertising trackers or analytics services.", "Мы не используем рекламные трекеры и сервисы аналитики."),
    ]],
    ["device", tx("What is saved on your device", "Что сохраняется на вашем устройстве"), [
      tx("A sign-in cookie, for up to 14 days, or up to 24 hours in the demo. In the browser's storage: a short-lived access token, the chosen language and company, and, while you answer an invitation, its link. They are needed for the site to work.",
        "Cookie для входа: до 14 дней, в демо до 24 часов. В хранилище браузера: краткосрочный токен доступа, выбранные язык и компания, а пока вы отвечаете на приглашение — его ссылка. Без них сайт не работает."),
    ]],
    ["see", tx("Who can see it", "Кто это видит"), [
      [
        tx("Company owners: employees' names, employment details, salaries and hourly rates, shifts, early-pay requests and the company log.", "Владельцы компании: имена, данные о работе, оклады и ставки, смены, запросы на досрочные выплаты и журнал компании."),
        tx("Department managers: names, shifts and requests of their department, without salaries or rates.", "Менеджеры отделов: имена, смены и запросы своего отдела, без окладов и ставок."),
        tx("Nobody at work sees your income, expenses, budgets, bills, goals, reserve or questions to the assistant.", "Ваши доходы, расходы, бюджеты, счета, цели, резерв и вопросы ассистенту не видит никто на работе."),
        tx("The people who run ARQAU can technically reach the database to keep it working and to answer your requests.", "Те, кто управляет ARQAU, технически имеют доступ к базе данных: чтобы она работала и чтобы выполнять ваши обращения."),
      ],
    ]],
    ["assistant", tx("The AI assistant and other services", "ИИ-ассистент и другие сервисы"), [
      tx("When you ask the assistant, your question, recent questions of the same conversation and the amounts and dates needed for the answer are sent to OpenRouter, which passes them to the companies that run the AI models: one writes the answer, another checks it. The amounts can include earned pay, spending by category (with the category names you typed), bills and goals (without their names). We do not add your name, email or employer. Do not type them, or card and ID numbers, into a question. ARQAU does not save the conversation. How long these companies keep it depends on their own rules.",
        "Когда вы спрашиваете ассистента, ваш вопрос, последние вопросы той же беседы и нужные для ответа суммы и даты отправляются в OpenRouter, а он передаёт их компаниям, у которых работают модели ИИ: одна пишет ответ, другая его проверяет. Среди сумм могут быть заработок, расходы по категориям (с вашими названиями категорий), счета и цели (без названий). Имя, email и работодателя мы не добавляем. Не пишите их, а также номера карт и документов, в вопросе. ARQAU беседу не сохраняет. Сколько её хранят эти компании, зависит от их правил."),
      tx("If the AI service is not available, ARQAU calculates the answer itself and says so under it.", "Если сервис ИИ недоступен, ARQAU рассчитывает ответ сам и пишет об этом под ответом."),
      tx("The site is hosted by Vercel and the server by Render. The service Resend sends emails only if email is switched on: it then receives the address and the text of the email. These companies can process data outside Kazakhstan. We do not sell data.",
        "Сайт размещён у Vercel, сервер — у Render. Письма отправляет сервис Resend, только если отправка включена: тогда он получает адрес и текст письма. Эти компании могут обрабатывать данные за пределами Казахстана. Мы не продаём данные."),
    ]],
    ["protect", tx("How it is stored and protected", "Как это хранится и защищается"), [
      tx("Records are kept in the server's database. Passwords and sign-in tokens are stored only as hashes. The server checks the rights of every request. There has been no independent security audit, and ARQAU has no security certificate. Please do not enter data you are not ready to trust to an early version.",
        "Записи хранятся в базе данных сервера. Пароли и токены входа хранятся только в виде хешей. Права проверяются на сервере при каждом запросе. Независимого аудита безопасности не было, сертификатов у ARQAU нет. Не вносите данные, которые не готовы доверить ранней версии."),
    ]],
    ["keep", tx("How long we keep it", "Сколько это хранится"), [
      tx("We have not set retention periods for accounts and Early Access addresses yet: they stay until you ask us to delete them. Periods will be set before real use.",
        "Сроки хранения аккаунтов и адресов раннего доступа пока не установлены: данные хранятся, пока вы не попросите их удалить. Сроки мы определим до реального использования."),
    ]],
    ["demo", tx("The demo is separate", "Демо — отдельно"), [
      tx("The demo opens a private copy of a made-up company, without your name or email. It closes after 24 hours and is deleted when a later visitor starts a demo. What you type there is kept until then, and questions to the assistant can go to the same AI service, so use only made-up data.",
        "Демо открывает личную копию вымышленной компании, без вашего имени и email. Она закрывается через 24 часа и удаляется, когда демо запустит кто-то из следующих посетителей. До этого введённое в ней сохраняется, а вопросы ассистенту могут уходить тому же сервису ИИ. Вводите там только вымышленные данные."),
    ]],
    ["rights", tx("See, correct or delete your data", "Посмотреть, исправить или удалить данные"), [
      tx("You can change or delete your own transactions, budgets, goals and bills in the app. To get a copy of your data, correct something else, or delete your account or Early Access address, write to us from the address in question. We do this by hand: there is no button for it yet. We will tell you if a company record, such as a paid request, has to stay, and why.",
        "Свои операции, бюджеты, цели и счета можно изменить или удалить в приложении. Чтобы получить копию данных, исправить что-то ещё, удалить аккаунт или адрес раннего доступа, напишите нам с этого адреса. Мы делаем это вручную: кнопки пока нет. Если запись компании, например о выплаченном запросе, должна остаться, мы скажем об этом и объясним почему."),
    ]],
  ];
  return (
    <div data-ui="app" className="min-h-dvh bg-canvas text-ink">
      <AuthHeader />
      <main className="mx-auto max-w-[760px] px-5 py-12 sm:px-8 sm:py-16">
        <h1 className="text-page font-bold tracking-[-0.03em] text-balance sm:text-display">{tx("Privacy policy", "Политика конфиденциальности")}</h1>
        <p className="mt-6 border-l-4 border-orange pl-5 text-lead">
          {tx("Draft of 27 December 2026. It describes how ARQAU works today. A lawyer has not reviewed it yet, and it will change before ARQAU is used with real companies.",
            "Черновик от 27 декабря 2026 года. Он описывает, как ARQAU работает сегодня. Юрист его ещё не проверял, и до работы с реальными компаниями текст изменится.")}
        </p>
        {sections.map(([id, title, blocks]) => (
          <section key={id} id={id} className="mt-10">
            <h2 className="text-[22px] font-bold leading-snug">{title}</h2>
            {blocks.map((block, index) => Array.isArray(block) ? (
              <ul key={index} className="mt-3 list-disc space-y-2 pl-5 text-[16px] leading-[1.65] text-ink-soft marker:text-orange-dark">
                {block.map((item) => <li key={item}>{item}</li>)}
              </ul>
            ) : <p key={index} className="mt-3 text-[16px] leading-[1.65] text-ink-soft">{block}</p>)}
          </section>
        ))}
        <section id="contact" className="mt-10 border-t border-ink pt-8">
          <h2 className="text-[22px] font-bold leading-snug">{tx("Contact", "Контакты")}</h2>
          <p className="mt-3 text-[16px] leading-[1.65] text-ink-soft">
            {tx("Questions and requests about your data: ", "Вопросы и обращения о ваших данных: ")}
            <a href={`mailto:${contactEmail}`} className="land-link break-words">{contactEmail}</a>
          </p>
          <p className="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-[16px]">
            <KeepLanguageLink href="/" className="land-link">{tx("ARQAU home page", "Главная страница ARQAU")}</KeepLanguageLink>
            <KeepLanguageLink href="/signup" className="land-link">{tx("Early access", "Ранний доступ")}</KeepLanguageLink>
          </p>
        </section>
      </main>
    </div>
  );
}
