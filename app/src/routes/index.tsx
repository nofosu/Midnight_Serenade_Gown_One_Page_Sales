import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import homeDocument from "../content/home.html?raw";

let addControlIndex = 0;
const bodyMarkup =
  homeDocument
    .match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1]
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(
      /class="button button--primary magnetic" type="submit" data-add-to-bag/g,
      () =>
        `class="${addControlIndex++ === 0 ? "product-add" : "final-add"} magnetic" type="submit" data-add-to-bag`,
    )
    .replace(/class="button button--secondary"/g, 'class="official-listing"')
    .replace(/class="button button--primary" type="button" data-mobile-add/g, 'class="mobile-add" type="button" data-mobile-add') ??
  "";

const productStructuredData = {
  "@context": "https://schema.org",
  "@type": "Product",
  name: "Midnight Serenade Gown",
  brand: { "@type": "Brand", name: "CNCSIT" },
  description:
    "Black ribbed bodycon gown with a high halter neckline, open sides, cross-lacing and thigh-high openings.",
  sku: "1005005178704027-black-S",
  color: "Black",
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "GBP",
    lowPrice: "39.99",
    highPrice: "39.99",
    offerCount: 3,
    availability: "https://schema.org/InStock",
    url: "https://cncsit.co.uk/products/midnight-serenade-gown",
  },
  aggregateRating: {
    "@type": "AggregateRating",
    ratingValue: "4.92",
    reviewCount: 70,
  },
};

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { name: "theme-color", content: "#050505" },
      { property: "product:price:amount", content: "39.99" },
      { property: "product:price:currency", content: "GBP" },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://cncsit.co.uk/products/midnight-serenade-gown?variant=43557759910084",
      },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16.png" },
      {
        rel: "preload",
        href: "/assets/fonts/cormorant-garamond-400.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/assets/fonts/manrope-400.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/assets/generated/midnight-anchor.jpg",
        as: "image",
      },
    ],
  }),
  component: Index,
});

function Index() {
  useEffect(() => {
    let cancelled = false;
    const insertedScripts: HTMLScriptElement[] = [];

    const loadScript = (src: string) =>
      new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.async = false;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Unable to load ${src}`));
        document.body.append(script);
        insertedScripts.push(script);
      });

    void (async () => {
      try {
        await loadScript("https://cdn.jsdelivr.net/npm/lenis@1.3.8/dist/lenis.min.js");
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.13.0/gsap.min.js");
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.13.0/ScrollTrigger.min.js");
        if (!cancelled) await loadScript("/app.js");
      } catch {
        document.body.classList.remove("is-loading");
        document.querySelector("#loader")?.classList.add("is-complete");
      }
    })();

    return () => {
      cancelled = true;
      insertedScripts.forEach((script) => script.remove());
    };
  }, []);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productStructuredData) }}
      />
      <div dangerouslySetInnerHTML={{ __html: bodyMarkup }} />
    </>
  );
}
