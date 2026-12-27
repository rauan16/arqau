/**
 * What the landing page may say about people, research and contacts.
 *
 * `null` means: not confirmed. The page then says nothing about it, and `npm run dev` shows a dashed note
 * with what is needed. Fill in a value only with proof at hand.
 */
type Text = { en: string; ru: string };

export type LandingFacts = {
  /**
   * Interviews held with HR and industry specialists, shown as "20+". Confirmed by the founder on 27 December 2026,
   * who keeps the list of respondents. Not only HR people: never call all of them HR interviews.
   */
  interviews: number | null;
  /** Restaurants and cafés. Three different things: messages sent, replies received, interviews held. */
  restaurants: { contacted: number; replied: number; interviewed: number } | null;
  /** `why` is the founder's own words. */
  founder: { name: Text; role: Text; why: Text };
  /** A mailbox somebody reads. It turns "Discuss a pilot" into an email with the questions already in it. */
  contactEmail: string | null;
  /** Address of the privacy policy: app/privacy. */
  privacyPolicy: string | null;
  /**
   * The explaining video of "Our solution": a YouTube or Vimeo address, or a file in `public` such as "/arqau.mp4".
   * Until it is set, its place shows a screen of the product.
   */
  solutionVideo: string | null;
};

export const landingFacts: LandingFacts = {
  interviews: 20,
  restaurants: null,
  founder: {
    name: { en: "Rauan Serikov", ru: "Рауан Сериков" },
    role: { en: "Founder", ru: "Основатель" },
    why: {
      en: "I started ARQAU because I experienced the payday gap myself. Even when your monthly income is enough, the timing of expenses can leave you short before payday. I wanted to build a solution that helps people access the money they've already earned and manage the rest of their month with more confidence.",
      ru: "Идея ARQAU появилась, потому что разрыв перед зарплатой знаком мне по собственному опыту. Даже когда месячного дохода хватает, расходы приходят не вовремя, и перед зарплатой денег может не остаться. Мне хотелось создать решение, которое помогает получить уже заработанные деньги и увереннее распоряжаться остатком месяца.",
    },
  },
  contactEmail: "rauan.serikov77@gmail.com",
  privacyPolicy: "/privacy",
  solutionVideo: null,
};
