import { Redirect } from "expo-router";

/** "More" was replaced by Profile (avatar on Home). Kept only so old links land in the right place. */
export default function More() {
  return <Redirect href="/profile" />;
}
