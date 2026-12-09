import { Card } from "@/components/ui/Card";
import { Nav } from "@/components/ui/Nav";
import { CTABand, Footer } from "@/components/ui/Footer";
import { FillPhoto } from "@/components/content/ContentBlocks";
import { photos } from "@/components/content/images";

export const metadata = {
  title: "Contact Us | Movera Removals & Storage",
  description: "Get in touch with Movera Removals & Storage — call, email, or visit us in Melbourne.",
  alternates: { canonical: "/contact" },
  openGraph: {
    title: "Contact Us | Movera Removals & Storage",
    description: "Get in touch with Movera Removals & Storage — call, email, or visit us in Melbourne.",
    url: "/contact",
  },
};

const office = { label: "Our Office", address: ["Suite 1208/530 Little Collins Street,", "Melbourne VIC 3000"] };

export default function ContactPage() {
  return (
    <div className="bg-gray-50 font-sans text-ink-600">
      <Nav />

      <section className="max-w-[1180px] mx-auto px-5 sm:px-8 pt-14 pb-12">
        <div className="grid gap-10 lg:gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="self-center">
            <div className="text-xs font-display font-semibold tracking-[1.5px] uppercase text-ink-400 mb-6">
              Contact Movera
            </div>
            <h1 className="font-display font-bold text-5xl leading-[1.1] text-ink-800 m-0 mb-6 max-w-[720px]">
              Get in touch.
            </h1>
            <p className="text-[17px] leading-[1.65] max-w-[640px] m-0">
              Questions about your move, a quote, or an existing booking? Our team is on hand across Melbourne and
              surrounding suburbs.
            </p>
          </div>
          <FillPhoto image={photos.team("The Movera team, ready to help with your move")} priority />
        </div>
      </section>

      <section className="max-w-[1180px] mx-auto px-5 sm:px-8 pb-16 grid md:grid-cols-3 gap-6">
        <Card>
          <div className="font-display font-semibold text-[16px] text-ink-800 mb-2">{office.label}</div>
          <address className="not-italic text-sm leading-[1.6]">
            {office.address.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </address>
        </Card>
        <Card>
          <div className="font-display font-semibold text-[16px] text-ink-800 mb-2">Call Us</div>
          <p className="m-0 text-sm leading-[1.6]">
            <a href="tel:0370741820" className="text-teal-500 no-underline hover:underline">
              03 7074 1820
            </a>
          </p>
        </Card>
        <Card>
          <div className="font-display font-semibold text-[16px] text-ink-800 mb-2">Email Us</div>
          <p className="m-0 text-sm leading-[1.6]">
            <a href="mailto:sales@themovera.com.au" className="text-teal-500 no-underline hover:underline">
              sales@themovera.com.au
            </a>
          </p>
        </Card>
      </section>

      <div className="max-w-[1180px] mx-auto px-8 py-16">
        <CTABand />
      </div>

      <Footer />
    </div>
  );
}
