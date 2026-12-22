import { createFileRoute } from "@tanstack/react-router";
import { Nav } from "@/components/Nav";
import { ContactSection } from "@/components/ContactSection";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
});

function ContactPage() {
  return (
    <div className="min-h-screen bg-background text-foreground pb-24">
      <Nav />
      <main className="pt-4 md:pt-20">
        <ContactSection />
      </main>
    </div>
  );
}
