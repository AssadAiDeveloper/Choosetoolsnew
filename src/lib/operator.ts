/**
 * Operator identity — single source of truth.
 *
 * `displayName` is the only operator-facing name the site shows. The legal
 * fields are intentionally empty: they must be supplied by the owner, not
 * guessed. `next.config.ts` warns during every build while any of them is
 * blank; no placeholder value is rendered on a public page.
 */
export const OPERATOR = {
  displayName: "ChooseTools",
  legalName: "",
  address: "",
  registrationNumber: "",
  contactEmail: "",
} as const;

export const ARTICLE_AUTHOR = OPERATOR.displayName;

export type OperatorField = Exclude<keyof typeof OPERATOR, "displayName">;

export function missingOperatorDetails(): OperatorField[] {
  return (["legalName", "address", "registrationNumber", "contactEmail"] as const).filter(
    (field) => OPERATOR[field].trim() === ""
  );
}
