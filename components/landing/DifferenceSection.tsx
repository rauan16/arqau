"use client";

import { motion } from "framer-motion";
import { CircleDollarSign, Sparkles, HandCoins, Shuffle, MessageCircle, ShieldCheck } from "lucide-react";
import { useTranslation } from "@/lib/language-context";

const features = [
  [CircleDollarSign, "Earned wages", "See what you have already earned, in real time."],
  [Sparkles, "Smart recommendations", "Get a clear, context-aware amount — not just a limit."],
  [HandCoins, "Expense planning", "Keep track of your bills and upcoming payments."],
  [Shuffle, "What-if simulator", "Try different scenarios and plan with confidence."],
  [MessageCircle, "AI financial assistant", "Get clear explanations in plain language."],
  [ShieldCheck, "Build your reserve", "Create a safety net for the future."],
];

const easeOut = [0.22, 1, 0.36, 1] as const;

export default function DifferenceSection() {
  const { t } = useTranslation();
  return (
    <section id="difference" className="py-28 lg:py-36 bg-cream">
      <div className="container-arqau grid lg:grid-cols-[0.85fr_1.5fr] gap-16 lg:gap-24 items-start">
        <div className="lg:sticky lg:top-32">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.5, ease: easeOut }}
            className="eyebrow mb-5 uppercase"
          >
            {t.landing.differenceEyebrow}
          </motion.p>

          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6, ease: easeOut }}
            className="text-[36px] sm:text-[46px] lg:text-[52px] font-extrabold leading-[1.03] tracking-[-0.02em] max-w-[460px] text-balance"
          >
            {t.landing.differenceTitle}
            <br />
            <span className="font-serif italic font-medium text-orange-dark">{t.landing.differenceSubtitle}</span>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6, delay: 0.1, ease: easeOut }}
            className="mt-6 text-[16px] leading-[1.7] text-ink-soft max-w-[400px]"
          >
            {t.landing.differenceBody}
          </motion.p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
          {features.map(([Icon, title, copy], index) => (
            <motion.div
              key={`feature-${index}`}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.5, delay: index * 0.07, ease: easeOut }}
              className="card p-6 min-h-[170px] flex flex-col"
            >
              <div className="w-11 h-11 rounded-full border border-orange/25 bg-orange-soft flex items-center justify-center text-orange-dark mb-4">
                <Icon size={18} strokeWidth={1.7} />
              </div>
              <h3 className="text-[15px] font-semibold mb-1.5 reveal-text">{title as string}</h3>
              <p className="text-[13.5px] leading-[1.6] text-ink-soft reveal-text">{copy as string}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
