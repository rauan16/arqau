/**
 * What the landing page may say about people, research and contacts.
 *
 * `null` means: not confirmed. The page then says nothing about it, and `npm run dev` shows a dashed note
 * with what is needed. Fill in a value only with proof at hand.
 */
type Text = { en: string; ru: string };

export type LandingFacts = {
  /**
   * The study of AI and personal finance. Needed first: the export of the form without names, counted by unique people
   * and by group. On 27 December 2026 there is none, so the page does not mention the study or its size.
   */
  survey: { participants: number } | null;
  /**
   * Companies that agreed to take part in the pilot and allowed ARQAU to show their names and logos. The founder
   * confirmed it on 27 December 2026. The agreement is verbal: never write signed, launched, customer or paying.
   */
  pilots: string[];
  /** Named in the privacy policy as the person who runs ARQAU. */
  founder: { name: Text };
  /** A mailbox somebody reads. "Discuss a pilot" offers three ways to write to it, with the questions already in the letter. */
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
  survey: null,
  pilots: ["Navat", "Del Cappuccino"],
  founder: {
    name: { en: "Rauan Serikov", ru: "Рауан Сериков" },
  },
  contactEmail: "rauan.serikov77@gmail.com",
  privacyPolicy: "/privacy",
  solutionVideo: null,
};
