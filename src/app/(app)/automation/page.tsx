import { redirect } from "next/navigation";

/** The old automation hub moved: Home is the intent-first start page. */
export default function AutomationRedirect() {
  redirect("/home");
}
