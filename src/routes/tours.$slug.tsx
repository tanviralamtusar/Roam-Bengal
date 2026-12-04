import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, DollarSign } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WhatsAppFloat } from "@/components/whatsapp-float";
import { TourCard, formatPrice } from "@/components/tour-card";
import { Button } from "@/components/ui/button";
import { BookingDialog } from "@/components/tour/booking-dialog";
import { PhotoFrame, gradientFor } from "@/components/ui/photo-frame";
import { FormatDocument, FormatText } from "@/components/ui/format-text";
import { TourBookingCta, TourPricing, PriceTierCards } from "@/components/tour/tour-pricing";
import { BestValueTours } from "@/components/tour/best-value-tours";
import { FaqAccordion } from "@/components/ui/faq-accordion";
import tripadvisorImg from "@/assets/tripadvisor.webp";
import googleReviewsImg from "@/assets/google_reviews_regenerated.webp";
import { getTourBySlug, listPublishedPosts, listPublishedTours } from "@/lib/site-content.functions";
import { getSeoMeta } from "@/lib/seo.functions";
import { resolveMapEmbedSrc } from "@/lib/map-embed";
import { buildSeoMeta } from "@/lib/seo-head";
import { toTourDTO } from "@/lib/tour-dto";
import { useTourDraft } from "@/lib/tour-preview";
import { useSiteSettings } from "@/hooks/use-site-settings";
import {
  TOUR_FACT_DEFAULTS,
  TOUR_FACT_KEYS,
  TOUR_FACT_META,
  overviewParagraphs,
  plainText,
  type BlogPostSummaryDTO,
  type TourDTO,
  type TourFactKey,
  type TourSummaryDTO,
} from "@/lib/content-types";

export const Route = createFileRoute("/tours/$slug")({
  /**
   * `?preview=1` puts the page in admin-preview mode: it takes its content from the
   * editor ver postMessage instead of the database. Nothing else on the site links
   * here with a search param, so anything unrecognised is simply dropped.
   */
  // The router JSON-parses search values, so `?preview=1` arrives as the number 1.
  validateSearch: (search: Record<string, unknown>): { preview?: true } => {
    const raw = search.preview;
    const on = raw === 1 || raw === "1" || raw === true || raw === "true";
    return on ? { preview: true } : {};
  },
  loaderDeps: ({ search }) => ({ preview: search.preview === true }),
  loader: async ({ params, deps }) => {
    const [tour, allTours, allPosts] = await Promise.all([
      getTourBySlug({ data: { slug: params.slug } }),
      listPublishedTours(),
      listPublishedPosts(),
    ]);
    // A previewed tour is usually a draft, and a brand-new one has no row at all —
    // in preview mode the real content arrives from the parent window, so an empty
    // shell is the correct starting state rather than a 404.
    if (!tour) {
      if (deps.preview) {
        return { tour: blankTour(params.slug), allTours, allPosts, seoMeta: null };
      }
      throw notFound();
    }

    const seoMeta = await getSeoMeta({ data: { entity_type: "tour", entity_id: tour.id } });

    return { tour, allTours, allPosts, seoMeta };
  },
  head: ({ loaderData }) => {
    const tour = loaderData?.tour;
    if (!tour) return {};
    
    return buildSeoMeta(loaderData.seoMeta, {
      title: `${tour.title} — Roam Bengal`,
      description: overviewParagraphs(tour.overview).map(plainText).find(Boolean) ?? "",
      image: tour.heroImage ?? tour.images[0]?.url ?? undefined,
      urlPath: `/tours/${tour.slug}`
    });
  },
  component: TourDetail,
});

const TABS = [
  ["overview", "Overview"],
  ["highlights", "Highlights"],
  ["itinerary", "Itinerary"],
  ["cost", "Cost"],
  ["inclusions", "Inclusions"],
  ["advice", "Advise"],
  ["faq", "FAQs"],
  ["map", "Map"],
  ["video", "Video"],
] as const;

function TourDetail() {
  const { tour: saved, allTours, allPosts } = Route.useLoaderData();
  const { preview } = Route.useSearch();
  const { tour_pricing } = useSiteSettings();

  // In preview mode the editor's unsaved form wins over whatever is in the database.
  const draft = useTourDraft(preview === true);
  const tour = draft ?? saved;

  const related = resolveRelated(tour, allTours);
  const relatedPosts = resolveRelatedPosts(tour, allPosts);
  const bestValuePicks = allTours
    .filter((t) => t.slug !== tour.slug && !related.some((r) => r.slug === t.slug))
    .sort((a, b) => (a.priceUsd ?? Infinity) - (b.priceUsd ?? Infinity));
  const facts = TOUR_FACT_KEYS.map((key) => [key, factValue(tour, key)] as const).filter(
    (entry): entry is readonly [TourFactKey, string] => Boolean(entry[1]),
  );

  // Sidebar reassurances are policy copy, identical on every tour, so they live in the
  // `tour_pricing` site setting next to the wording of the price block below them.
  const sidebarPromises = tour_pricing.sidebar_promises.filter(Boolean);

  // The hero leads the mosaic and the gallery fills in behind it, matching how cards
  // resolve their image (`heroImage ?? images[0]`). Letting the gallery win instead would
  // mean setting a hero had no effect on the page the hero was picked for. A hero that is
  // also in the gallery must not take two tiles.
  const gallery = tour.heroImage
    ? [
        { url: tour.heroImage, alt: tour.heroImageAlt, title: tour.heroImageTitle ?? "" },
        ...tour.images.filter((img) => img.url !== tour.heroImage),
      ]
    : tour.images;

  return (
    <>
      <div className="bg-green-dark">
        <SiteHeader logo="light" />
      </div>

      {/* Everything between the header and the footer sits on the sand page background. */}
      <div className="bg-sand">
        {/* Gallery mosaic: 1 large + 3.
            The grid gets a fixed height and the tiles fill their tracks, matching
            `.pkg-gallery` in the reference design. Per-tile aspect ratios cannot work
            here: the two rows are equal `1fr`, so the wide top-right tile's ratio would
            set both row heights and the row-spanning big tile would end up twice as tall
            as the column beside it. Ratios still drive the mobile layout, where the big
            photo runs full width over a row of three thumbnails rather than four
            full-width photos pushing the title a whole screen down. */}
        <div className="wrap grid grid-cols-3 gap-2 py-6 md:h-[400px] md:grid-cols-4 md:grid-rows-2 md:gap-3 lg:h-[560px] lg:-translate-x-[clamp(0px,calc((100vw-1240px)/2+24px),74px)] lg:grid-cols-[325px_325px_minmax(0,1fr)_minmax(0,1fr)]">
          <PhotoFrame
            src={gallery[0]?.url}
            alt={gallery[0]?.alt || `${tour.title} — main photograph`}
            title={gallery[0]?.title}
            gradient={gradientFor(tour.slug)}
            priority
            placeholderLabel={`images/pkg-${tour.slug}-1.jpg`}
            className="col-span-3 aspect-[16/10] rounded-2xl md:col-span-2 md:row-span-2 md:aspect-auto lg:h-[510px] lg:w-[650px]"
          />
          {[1, 2, 3].map((i) => (
            <PhotoFrame
              key={i}
              src={gallery[i]?.url}
              alt={gallery[i]?.alt || `${tour.title} — photograph ${i + 1}`}
              title={gallery[i]?.title}
              gradient={gradientFor(`${tour.slug}-${i}`)}
              placeholderLabel={`images/pkg-${tour.slug}-${i + 1}.jpg`}
              className={`aspect-[4/3] rounded-xl md:aspect-auto md:rounded-2xl ${i === 1 ? "md:col-span-2 lg:h-[250px] lg:w-[630px]" : i === 2 ? "lg:h-[250px] lg:w-[308.69px]" : i === 3 ? "lg:h-[250px] lg:w-[308.69px] lg:translate-x-[78px]" : ""}`}
            />
          ))}
        </div>

        <div className="wrap grid gap-10 pb-20 lg:-translate-x-[clamp(0px,calc((100vw-1240px)/2+24px),74px)] lg:grid-cols-[1fr_300px] lg:gap-6 xl:grid-cols-[1fr_240px]">
          <main id="main" className="min-w-0">
            <nav className="text-[0.85rem] text-muted" aria-label="Breadcrumb">
              <Link to="/" className="hover:text-green">
                Home
              </Link>
              {" / "}
              <Link to="/tours" className="hover:text-green">
                Tours
              </Link>
              {" / "}
              <span className="text-ink">{tour.title}</span>
            </nav>

            <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
              <h1 className="font-display text-[clamp(2rem,4.2vw,2.9rem)] leading-tight text-green">
                {tour.title}
              </h1>
              <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full bg-gold text-ink">
                <span className="font-display text-[1.9rem] leading-none font-bold">
                  {tour.durationDays}
                </span>
                <span className="mt-0.5 text-[0.85rem] font-semibold">Days</span>
              </div>
            </div>

            <div className="mt-6 h-px bg-rule" />

            {facts.length ? (
              // Two columns on a phone leave ~110px for the text, which a label like
              // "Accommodation" only fits at the smaller size; `break-words` is the fallback
              // for anything longer on the narrowest screens.
              <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-7">
                {facts.map(([key, value]) => (
                  <div key={key} className="flex items-center gap-2.5 md:gap-3.5">
                    <span aria-hidden="true" className="w-8 shrink-0 text-center text-[1.7rem] leading-none md:w-10 md:text-[2.1rem]">
                      {TOUR_FACT_META[key].icon}
                    </span>
                    <div className="min-w-0 break-words">
                      <div className="text-[0.85rem] leading-6 text-muted md:text-[1rem]">
                        {TOUR_FACT_META[key].label}
                      </div>
                      <div className="text-[0.95rem] leading-6 font-semibold text-ink md:text-[1.05rem]">{value}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="sticky top-0 z-20 -mx-1 mt-9 overflow-x-auto border-y border-rule bg-sand/95 backdrop-blur">
              <div className="flex gap-1.5 px-1 py-2.5">
                {TABS.filter(([id]) => hasSection(tour, id)).map(([id, label]) => (
                  <a
                    key={id}
                    href={`#${id}`}
                    className="rounded-full px-4 py-2 text-[1rem] font-medium whitespace-nowrap text-muted hover:bg-mint hover:text-green"
                  >
                    {id === "itinerary" && tour.category === "day-tour"
                      ? "Full-Day Itinerary"
                      : label}
                  </a>
                ))}
              </div>
            </div>

            <div className="tour-sections mt-10 flex flex-col gap-12">
              {tour.overview || tour.overviewTip ? (
                <Section id="overview" title="📜 Trip Overview">
                  {tour.overview ? (
                    <div className="blog-body tour-overview text-[0.92rem] leading-7 text-ink/85">
                      <FormatDocument>{tour.overview}</FormatDocument>
                    </div>
                  ) : null}
                  {tour.overviewTip ? (
                    <div className="rounded-xl border-l-4 border-gold bg-mint p-4 text-[0.88rem] leading-6">
                      💡 <strong>Good to know:</strong> <FormatText>{tour.overviewTip}</FormatText>
                    </div>
                  ) : null}
                </Section>
              ) : null}

              {tour.highlights.length ? (
                <Section id="highlights" title="⭐ Trip Highlights">
                  <ul className="flex flex-col gap-2.5">
                    {tour.highlights.map((h) => (
                      <li key={h} className="flex gap-3 text-[0.9rem] leading-6">
                        <span className="mt-0.5 text-green-bright">✓</span>
                        <span>
                          <FormatText>{h}</FormatText>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}

              {tour.glance.length ? (
                <Section id="glance" title="📍 Journey at a Glance">
                  <ul className="flex flex-col gap-2.5">
                    {tour.glance.map((g, index) => (
                      <li key={`${g.when}-${g.detail}-${index}`} className="text-[0.9rem] leading-6">
                        {g.when ? (
                          <strong className="text-green-dark"><FormatText>{g.when}</FormatText></strong>
                        ) : null}
                        {g.when && g.detail ? " — " : null}
                        {g.detail ? <FormatText>{g.detail}</FormatText> : null}
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}

              {tour.addons.length ? (
                <Section id="addons" title="➕ Optional Add-Ons">
                  <div className="flex flex-col gap-3">
                    {tour.addons.map((a) => (
                      <div
                        key={a.title}
                        className="rounded-xl border border-rule p-4 text-[0.9rem] leading-6"
                      >
                        <span aria-hidden="true">{a.icon}</span>{" "}
                        <strong className="text-green-dark">{a.title}:</strong> <FormatText>{a.detail}</FormatText>
                      </div>
                    ))}
                  </div>
                </Section>
              ) : null}

              {tour.itinerary.length ? (
                <Section
                  id="itinerary"
                  title={tour.category === "day-tour" ? "🗺️ Full-Day Itinerary" : "🗺️ Day-by-Day Itinerary"}
                  headingClassName="font-body text-base"
                >
                  <ol className="flex flex-col gap-6">
                      {tour.itinerary.map((day, i) => (
                        <li key={day.day} className="relative flex gap-4">
                          {i < tour.itinerary.length - 1 ? (
                            <span
                              aria-hidden="true"
                              className="absolute top-10 -bottom-6 left-5 w-0 border-l-2 border-dashed border-green/35"
                            />
                          ) : null}
                          <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange text-[0.95rem] font-bold text-white">
                            {day.day}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="py-1 font-body text-base font-bold text-green-dark">
                              {day.title}
                            </h3>
                            {day.detail ? (
                              <div className="blog-body mt-1.5 text-[0.9rem] leading-7 text-ink/85">
                                <FormatDocument>{day.detail}</FormatDocument>
                              </div>
                            ) : null}
                          </div>
                        </li>
                      ))}
                  </ol>
                </Section>
              ) : null}

              {tour.inclusions.length || tour.exclusions.length ? (
                <div
                  id="inclusions"
                  className="scroll-mt-24 rounded-2xl border border-rule bg-paper p-6 font-body text-[16px] shadow-sm"
                >
                  <h2 className="mb-4 font-body text-[16px] font-bold text-green-dark">
                    🛑 What's Included
                  </h2>
                  <div className="flex flex-col gap-5">
                    {tour.inclusions.length ? (
                      <div>
                        <h3 className="font-body text-[16px] font-bold text-green-dark">
                          ✅ Included
                        </h3>
                        <ul className="mt-2 flex flex-col gap-1.5 text-[16px] leading-6">
                          {tour.inclusions.map((i) => (
                            <li key={i}>• <FormatText>{i}</FormatText></li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {tour.exclusions.length ? (
                      <div>
                        <h3 className="font-body text-[16px] font-bold text-rust">
                          ❌ Not Included
                        </h3>
                        <ul className="mt-2 flex flex-col gap-1.5 text-[16px] leading-6">
                          {tour.exclusions.map((i) => (
                            <li key={i}>• <FormatText>{i}</FormatText></li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {tour.offers.length || (tour.priceUsd !== null && !tour.priceTiers.length) ? (
                <Section
                  id={tour.priceTiers.length ? "offers" : "cost"}
                  title="💵 Tour Price & Offers"
                >
                  {tour.priceUsd !== null && !tour.priceTiers.length ? (
                    <p className="text-[0.92rem] leading-7">
                      <strong className="text-green-dark">
                        From {formatPrice(tour.priceUsd)} per person
                      </strong>
                      {tour.priceNote ? ` ${tour.priceNote}.` : "."} Larger groups reduce the
                      per-person rate — message us for a group quote.
                    </p>
                  ) : null}
                  {tour.offers.length ? (
                    <div className="grid gap-4 sm:grid-cols-3">
                      {tour.offers.map((offer) => (
                        <div
                          key={offer.title}
                          className="rounded-xl border border-rule bg-cream p-5"
                        >
                          <h4 className="font-display text-[0.98rem] font-bold text-green-dark">
                            {offer.title}
                          </h4>
                          <ul className="mt-3 flex flex-col gap-2 text-[0.82rem] leading-6 text-muted">
                            {offer.items.map((i) => (
                              <li key={i}>• <FormatText>{i}</FormatText></li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </Section>
              ) : null}

              {/* Price tiers, promises and the booking CTA. Renders nothing until a tour
                  has tiers, so the prose fallback above still covers older tours. */}
              <TourPricing tour={tour} />


              {tour.accessibility.length ? (
                <Section id="accessibility" title="♿ Accessibility & Special Requests">
                  <ul className="flex flex-col gap-2.5 rounded-xl bg-cream p-5">
                    {tour.accessibility.map((a) => (
                      <li key={a.label} className="text-[0.88rem] leading-6">
                        <strong className="text-green-dark">{a.label}:</strong> <FormatText>{a.detail}</FormatText>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}

              {tour.advice.length ? (
                <Section id="advice" title="🎯 Trip Advice & Responsibilities" headingClassName="font-body text-base">
                  <div className="flex flex-col text-[0.92rem] leading-6">
                    {tour.advice.map((block, index) => (
                      <div
                        key={block.title}
                        className="flex flex-col gap-1"
                        style={index ? { marginTop: `${1 + (block.gapBefore ?? 0) * 0.75}rem` } : undefined}
                      >
                        <AdviceLine title={block.title} detail={block.items[0] ?? ""} />
                        {block.items.slice(1).map((item) => {
                          const { title, detail } = splitAdviceItem(item);
                          return <AdviceLine key={`${block.title}-${item}`} title={title} detail={detail} />;
                        })}
                      </div>
                    ))}
                  </div>
                </Section>
              ) : null}

              {tour.pledge.length ? (
                <Section id="pledge" title="🌍 Responsible Travel Pledge">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {tour.pledge.map((p) => (
                      <div
                        key={p}
                        className="rounded-xl bg-mint p-4 text-[0.86rem] leading-6"
                      >
                        {p}
                      </div>
                    ))}
                  </div>
                </Section>
              ) : null}

              {tour.faqs.length ? (
                <Section id="faq" title="❓ Frequently Asked Questions" collapsible>
                  <FaqAccordion items={tour.faqs} />
                </Section>
              ) : null}

              {resolveMapEmbedSrc(tour.mapEmbed) ? (
                <Section id="map" title="🗺️ Tour Map">
                  <div className="aspect-video overflow-hidden rounded-xl border border-rule">
                    <iframe
                      src={resolveMapEmbedSrc(tour.mapEmbed) ?? undefined}
                      title={`${tour.title} route map`}
                      className="h-full w-full"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                </Section>
              ) : null}

              {tour.videoUrl ? (
                <Section id="video" title="📽️ Tour Video">
                  <div className="aspect-video overflow-hidden rounded-xl border border-rule">
                    <iframe
                      src={tour.videoUrl}
                      title={`${tour.title} video`}
                      className="h-full w-full"
                      loading="lazy"
                      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </Section>
              ) : null}

              {tour.whyItems.length ? (
                <Section id="why-tour" title="🌟 Why Choose Roam Bengal for This Tour">
                  <div className="flex flex-col gap-1 text-[0.92rem] leading-6">
                    {Array.from({ length: Math.ceil(tour.whyItems.length / 2) }, (_, index) => {
                      const title = tour.whyItems[index * 2] ?? "";
                      const description = tour.whyItems[index * 2 + 1];

                      return (
                        <p key={`${title}-${index}`}>
                          <strong className="font-semibold text-ink">
                            <FormatText>{title}</FormatText>
                          </strong>
                          {description ? (
                            <span className="text-muted">
                              {" – "}
                              <FormatText>{description}</FormatText>
                            </span>
                          ) : null}
                        </p>
                      );
                    })}
                  </div>
                </Section>
              ) : null}

              {tour.priceTiers.some((tier) => tier.label || tier.price !== null) ? (
                <TourBookingCta tour={tour} tours={allTours} />
              ) : null}
            </div>
          </main>

          {/* The gallery's fixed tile widths run 148px past `.wrap`; widen the sidebar to
              line up with its right edge, keeping a 16px gap to the viewport on narrower screens. */}
          <aside className="min-w-0 lg:sticky lg:top-6 lg:mr-[calc(-1*clamp(0px,calc((100vw-1240px)/2+24px),148px))] lg:h-fit">
            <div className="rounded-2xl border border-rule bg-cream p-6 shadow-sm">
              {/* The price shares the label block's last baseline, with lining figures so both
                  digits sit on it at full cap height. Wraps so a long "On request" drops
                  under the label on a phone instead of widening the whole page column. */}
              <div className="flex flex-wrap items-baseline-last justify-between gap-x-4 gap-y-2">
                <div>
                  <div className="font-body text-[1.75rem] leading-tight font-bold text-green">
                    Tour Cost
                  </div>
                  <div className="mt-0.5 font-body text-[0.9rem] leading-[1.2] text-muted">
                    Adult* From
                  </div>
                </div>
                <div className="font-display text-[2.75rem] leading-none font-bold whitespace-nowrap text-green lining-nums">
                  {(() => {
                    const price = formatPrice(tour.discountPriceUsd ?? tour.priceUsd);
                    return price.startsWith("$") ? (
                      <>
                        <DollarSign
                          aria-hidden="true"
                          className="mr-0.5 inline-block size-[2.35rem] align-[-3px]"
                          strokeWidth={2.5}
                        />
                        {price.slice(1)}
                      </>
                    ) : (
                      price
                    );
                  })()}
                </div>
              </div>

              {tour.childPriceUsd !== null ? (
                <div className="mt-2 text-[0.86rem] font-semibold text-ink">
                  {formatPrice(tour.discountChildPriceUsd ?? tour.childPriceUsd)}
                  <span className="ml-1 text-[0.75rem] font-normal text-muted">/ Child</span>
                </div>
              ) : null}

              {tour.priceBdt !== null ? (
                <div className="mt-1.5 text-[0.78rem] text-muted">
                  ৳{tour.priceBdt.toLocaleString("en-BD")} for Bangladeshi nationals
                </div>
              ) : null}
              <PriceTierCards
                tour={tour}
                className="mt-5 divide-y divide-rule rounded-lg border border-rule bg-paper px-4"
                compact
              />


              {sidebarPromises.length ? (
                <ul className="mt-6 flex flex-col gap-3.5 text-[1rem] leading-6">
                  {sidebarPromises.map((p) => (
                    // `text-left` sits on the <li> itself: the base `li { text-align: justify }`
                    // rule beats anything inherited from the <ul>, and justifying a short
                    // wrapped label stretches its words apart.
                    <li key={p} className="flex gap-2 text-left">
                      <span className="text-green-bright">✓</span>
                      <strong className="font-semibold text-ink">{p}</strong>
                    </li>
                  ))}
                </ul>
              ) : null}

              <BookingDialog
                tour={tour}
                tours={allTours}
                trigger={(open) => (
                  <>
                    <Button
                      type="button"
                      variant="ember"
                      onClick={open}
                      className="mt-6 w-full cta-pulse-glow hover:scale-[1.05]"
                    >
                      Book now
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                    <MobileBookingBar
                      price={formatPrice(tour.discountPriceUsd ?? tour.priceUsd)}
                      onBook={open}
                    />
                  </>
                )}
              />
            </div>

            <div className="mt-6 overflow-hidden rounded-2xl border border-rule bg-white shadow-sm">
              <img
                src={tripadvisorImg}
                alt="Tripadvisor 2021 Certificate of Excellence"
                className="block h-auto w-full"
                loading="lazy"
              />
            </div>

            {bestValuePicks.length ? (
              <div className="mt-6">
                <BestValueTours tours={bestValuePicks} />
              </div>
            ) : null}

            <div className="mt-6 overflow-hidden rounded-2xl border border-rule bg-white shadow-sm">
              <img
                src={googleReviewsImg}
                alt="Google Reviews 4.9 rating"
                className="block h-auto w-full"
                loading="lazy"
              />
            </div>
          </aside>
        </div>

        {related.length ? (
          <section className="bg-cream py-16">
            <div className="wrap">
              <h2 className="mb-8 font-display text-[1.6rem] text-green">
                You Might Also Like
              </h2>
              <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">
                {related.map((r) => (
                  <TourCard key={r.id} tour={r} />
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {relatedPosts.length ? (
          <section className="py-16">
            <div className="wrap">
              <h2 className="mb-8 font-display text-[1.6rem] text-green">From the Blog</h2>
              <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
                {relatedPosts.map((post) => (
                  <Link
                    key={post.id}
                    to="/blog/$slug"
                    params={{ slug: post.slug }}
                    className="group flex flex-col gap-3"
                  >
                    <PhotoFrame
                      src={post.coverImage}
                      alt={post.title}
                      gradient={gradientFor(post.slug)}
                      className="aspect-[16/10] w-full rounded-2xl"
                    />
                    <h3 className="font-display text-[1.05rem] leading-snug font-bold text-ink group-hover:text-green">
                      {post.title}
                    </h3>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </div>

      <SiteFooter />
      {/* Scroll room so the fixed booking bar never covers the end of the footer. */}
      <div aria-hidden="true" className="h-[72px] pb-[env(safe-area-inset-bottom)] lg:hidden" />
      <WhatsAppFloat className="max-lg:bottom-[calc(88px+env(safe-area-inset-bottom))]" />
    </>
  );
}

/**
 * Below `lg` the sidebar price box lands after the entire itinerary, so this bar keeps
 * booking one tap away. It opens the sidebar's own dialog (it is rendered from that
 * dialog's trigger) rather than mounting another. `z-40` keeps it under the mobile nav
 * drawer's `z-50`; the dialog itself opens in the top layer.
 */
function MobileBookingBar({ price, onBook }: { price: string; onBook: () => void }) {
  const priced = price.startsWith("$");
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-paper/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden">
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-4 px-5 sm:px-10">
        <div className="min-w-0 leading-tight">
          <div className="text-[0.75rem] text-muted">{priced ? "From" : "Price"}</div>
          <div className="truncate font-display text-[1.35rem] font-bold text-green">
            {price}
            {priced ? (
              <span className="ml-1 font-body text-[0.75rem] font-normal text-muted">/ person</span>
            ) : null}
          </div>
        </div>
        <Button type="button" variant="ember" onClick={onBook} className="shrink-0 px-7">
          Book now
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/** Empty shell for preview mode, replaced the moment the editor's draft arrives. */
function blankTour(slug: string): TourDTO {
  return toTourDTO({ slug, title: "Untitled tour" });
}

function Section({
  id,
  title,
  headingClassName,
  collapsible = false,
  children,
}: {
  id: string;
  title: string;
  headingClassName?: string;
  collapsible?: boolean;
  children: React.ReactNode;
}) {
  const heading = (
    <h2 className={`mb-4 ${headingClassName ?? "font-display text-[1.75rem]"} text-green`}>
      {title}
    </h2>
  );

  return (
    <section id={id} className="scroll-mt-24">
      {collapsible ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 outline-none [&::-webkit-details-marker]:hidden">
            {heading}
            <ChevronDown
              aria-hidden="true"
              className="mb-4 h-5 w-5 shrink-0 text-green transition-transform duration-200 group-open:rotate-180"
            />
          </summary>
          <div className="flex flex-col gap-4">{children}</div>
        </details>
      ) : (
        <>
          {heading}
          <div className="flex flex-col gap-4">{children}</div>
        </>
      )}
    </section>
  );
}

function AdviceLine({ title, detail }: { title: string; detail: string }) {
  return (
    <p>
      {title ? (
        <strong className="font-semibold text-ink">
          <FormatText>{title}</FormatText>
        </strong>
      ) : null}
      {detail ? (
        <span className="text-muted">
          {title ? " – " : ""}
          <FormatText>{detail}</FormatText>
        </span>
      ) : null}
    </p>
  );
}

function splitAdviceItem(item: string): { title: string; detail: string } {
  // The bold phrase can sit behind wrapper markup the toolbar adds (e.g. a
  // font-size <span>), so search for it anywhere rather than anchoring to
  // the start of the string.
  const bold = item.match(/<strong[^>]*>([\s\S]*?)<\/strong>|\*\*([\s\S]*?)\*\*/i);
  if (!bold || bold.index === undefined) return { title: "", detail: item };

  const prefix = item.slice(0, bold.index);
  const rest = item.slice(bold.index + bold[0].length);
  const separator = rest.match(/^\s*(?:—|-|:)\s*/);
  const detail = separator ? rest.slice(separator[0].length) : rest.trimStart();

  return { title: `${prefix}${bold[1] ?? bold[2] ?? ""}`.trim(), detail };
}

function hasSection(tour: TourDTO, id: string): boolean {
  switch (id) {
    case "overview":
      return Boolean(tour.overview || tour.overviewTip);
    case "highlights":
      return tour.highlights.length > 0;
    case "itinerary":
      return tour.itinerary.length > 0;
    // `#cost` is the pricing block when tiers exist, and the older price/offers prose
    // otherwise — either way the tab has somewhere to scroll to.
    case "cost":
      return (
        tour.priceTiers.length > 0 || tour.offers.length > 0 || tour.priceUsd !== null
      );
    case "inclusions":
      return tour.inclusions.length > 0 || tour.exclusions.length > 0;
    case "advice":
      return tour.advice.length > 0;
    case "faq":
      return tour.faqs.length > 0;
    case "map":
      return Boolean(tour.mapEmbed);
    case "video":
      return Boolean(tour.videoUrl);
    default:
      return false;
  }
}

/**
 * Facts fall back to values derived from other columns and then to the house defaults, so
 * a tour with an empty `facts` object still renders a full grid rather than nothing. The
 * derived value sits in the middle because it is about this tour, while the default is
 * only about the typical tour.
 */
function factValue(tour: TourDTO, key: TourFactKey): string | undefined {
  const stored = tour.facts[key];
  if (stored) return stored;
  return derivedFact(tour, key) ?? TOUR_FACT_DEFAULTS[key];
}

function derivedFact(tour: TourDTO, key: TourFactKey): string | undefined {
  switch (key) {
    case "tour_type":
      return tour.activityLabel ?? undefined;
    case "tour_duration":
      return tour.durationLabel ?? undefined;
    case "tour_location":
    case "departure":
    case "arrival":
      return tour.destinationLabel ?? undefined;
    case "accommodation":
      return tour.category === "day-tour" ? "Not required" : undefined;
    default:
      return undefined;
  }
}

/** Explicit `related_slugs` win; otherwise fall back to other tours, nearest first. */
function resolveRelated(tour: TourDTO, all: TourSummaryDTO[]): TourSummaryDTO[] {
  const others = all.filter((t) => t.slug !== tour.slug);
  if (tour.relatedSlugs.length) {
    const picked = tour.relatedSlugs
      .map((slug) => others.find((t) => t.slug === slug))
      .filter((t): t is TourSummaryDTO => Boolean(t));
    if (picked.length) return picked.slice(0, 3);
  }
  return others.slice(0, 3);
}

/** Curated `relatedPostSlugs` win; otherwise fall back to `listPublishedPosts`' own order.
 *  Mirrors `resolveRelated` above. */
function resolveRelatedPosts(
  tour: TourDTO,
  allPosts: BlogPostSummaryDTO[],
): BlogPostSummaryDTO[] {
  if (tour.relatedPostSlugs.length) {
    const picked = tour.relatedPostSlugs
      .map((slug) => allPosts.find((p) => p.slug === slug))
      .filter((p): p is BlogPostSummaryDTO => Boolean(p));
    if (picked.length) return picked.slice(0, 3);
  }
  return allPosts.slice(0, 3);
}
