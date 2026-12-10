import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md rounded-lg border bg-card p-6 text-center">
      <h1 className="text-lg font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">This link doesn't match a page in the Rollout Tracker.</p>
      <Link href="/" className="mt-4 inline-block text-sm font-medium underline">Go to the overview</Link>
    </div>
  );
}
