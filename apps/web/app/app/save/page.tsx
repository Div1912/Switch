"use client";
// Save, and pay less, inside the app. Outside it, the same thing is /save.
import { Save } from "../../../lib/Save";
import { PageHead } from "../../../lib/ui";

export default function SaveInApp() {
  return (
    <>
      <PageHead title="Save" sub="Some savers want to leave now, for a small discount. Save as usual and you take their place first. The rest goes into the pool." />
      <Save inApp />
    </>
  );
}
