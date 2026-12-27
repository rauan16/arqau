/**
 * What the landing page may say about people, research and contacts.
 *
 * `null` or an empty list means: not confirmed. The published page then says nothing about it, and
 * `npm run dev` shows a dashed note with what is needed. Fill in a value only with proof at hand.
 */
type Text = { en: string; ru: string };

export type LandingFacts = {
  /** Interviews counted from a list of respondents, without duplicates. */
  hrInterviews: number | null;
  /** Restaurants that confirmed in writing that they are on the waitlist and may be mentioned. Not pilots, not customers. */
  waitlistRestaurants: number | null;
  /** `why` is the person's own words. */
  team: { name: Text; role: Text; did: Text; why?: Text }[];
  /** A mailbox somebody reads. It turns "Discuss a pilot" into an email with the questions already in it. */
  contactEmail: string | null;
  /** Address of the privacy policy: app/privacy. */
  privacyPolicy: string | null;
  /**
   * The presentation video: a YouTube or Vimeo address, or a file in `public` such as "/arqau.mp4".
   * Until it is set, the page has no video section.
   */
  projectVideo: string | null;
};

export const landingFacts: LandingFacts = {
  hrInterviews: null,
  waitlistRestaurants: null,
  team: [
    {
      name: { en: "Rauan Serikov", ru: "Рауан Сериков" },
      role: { en: "Founder", ru: "Основатель" },
      did: {
        en: "Owns the ARQAU product, from the first research to the version you can open today. Before ARQAU: co-founder of an EdTech platform with more than 1,000 registered users (a separate project), finance internships, three published research papers and the BEST Workshop at Shanghai University of Finance and Economics.",
        ru: "Отвечает за продукт ARQAU: от первых исследований до версии, которую можно открыть сегодня. До ARQAU: соосновательство EdTech-платформы с более чем 1000 зарегистрированных пользователей (отдельный проект), стажировки в сфере финансов, три опубликованные научные работы и BEST Workshop в Шанхайском университете финансов и экономики.",
      },
      why: {
        en: "I started ARQAU because I experienced the payday gap myself. Even when your monthly income is enough, the timing of expenses can leave you short before payday. I wanted to build a solution that helps people access the money they've already earned and manage the rest of their month with more confidence.",
        ru: "Идея ARQAU появилась, потому что разрыв перед зарплатой знаком мне по собственному опыту. Даже когда месячного дохода хватает, расходы приходят не вовремя, и перед зарплатой денег может не остаться. Мне хотелось создать решение, которое помогает получить уже заработанные деньги и увереннее распоряжаться остатком месяца.",
      },
    },
  ],
  contactEmail: "rauan.serikov77@gmail.com",
  privacyPolicy: "/privacy",
  projectVideo: null,
};
