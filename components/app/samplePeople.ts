import { useAuth } from "@/lib/auth-context";
import { useText } from "@/lib/language-context";

const LABELS: [RegExp, [string, string]][] = [
  [/^(?:Сотрудник|Employee)( \d+)?$/, ["Employee", "Сотрудник"]],
  [/^(?:Менеджер|Manager)$/, ["Manager", "Менеджер"]],
  [/^(?:Владелец компании|Company owner)$/, ["Company owner", "Владелец компании"]],
];

/**
 * People of the demo carry their role instead of a name, written in the language the demo was opened in.
 * This shows the label in the language being read. Names in real accounts are never touched.
 */
export function usePersonLabel() {
  const tx = useText();
  const demo = !!useAuth().user?.demo;
  return (name?: string | null): string => {
    if (!demo || !name) return name ?? "";
    for (const [pattern, [en, ru]] of LABELS) {
      const match = pattern.exec(name);
      if (match) return tx(en, ru) + (match[1] ?? "");
    }
    return name;
  };
}
