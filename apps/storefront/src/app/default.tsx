import { notFound } from "next/navigation";

// Parallel chrome slots must never retain a previous page body when navigating
// to an unmatched URL. Actual API/metadata route handlers remain authoritative.
export default function DefaultPage() { notFound(); }
