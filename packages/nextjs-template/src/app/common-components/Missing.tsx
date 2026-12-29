import Link from "next/link";
import { Button } from "@/components/ui/button";

export const Missing = () => (
  <>
    <h1 className="mb-4 text-6xl font-extrabold tracking-tight text-primary">
      404
    </h1>
    <p className="mb-4 text-3xl tracking-tight font-bold text-gray-700 md:text-4xl dark:text-white">
      Something&apos;s missing.
    </p>
    <p className="mb-4 text-lg font-light text-gray-500 dark:text-gray-400">
      Sorry, we can&apos;t find that page. You&apos;ll find lots to explore on
      the home page.
    </p>
    <Button asChild className="my-4">
      <Link href="/">Back to Homepage</Link>
    </Button>
  </>
);
