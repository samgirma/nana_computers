import { createFileRoute } from "@tanstack/react-router";
import { CatalogPage, catalogSearchSchema } from "@/components/CatalogPage";

export const Route = createFileRoute("/catalog")({
  validateSearch: catalogSearchSchema,
  component: CatalogPage,
});
