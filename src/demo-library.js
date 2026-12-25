export const demoLibrary = Object.freeze([
  {
    id: "ax7-master-spec",
    title: "AX7 Engineering Master Specification",
    ownerId: "demo-owner-quality",
    ownerName: "Quality Engineering (demo owner)",
    updatedAt: "2025-01-08T09:00:00.000Z",
    sourceUrl: "demo://fact-recall/specifications/ax7-master",
    excerpt: "AX7 standard lead time: 4 weeks after an approved order.",
    derivedFromDocumentId: null,
    derivationNote: null
  },
  {
    id: "ax7-sales-sheet",
    title: "AX7 Sales Product Sheet",
    ownerId: "demo-owner-sales",
    ownerName: "Product Marketing (demo owner)",
    updatedAt: "2025-01-22T09:00:00.000Z",
    sourceUrl: "demo://fact-recall/sales/ax7-product-sheet",
    excerpt: "Typical dispatch is within four weeks after order approval.",
    derivedFromDocumentId: "ax7-master-spec",
    derivationNote: "The synthetic catalog marks this sales sheet as based on the master specification."
  },
  {
    id: "ax7-distributor-catalog",
    title: "AX7 Distributor Catalog Entry",
    ownerId: "demo-owner-catalog",
    ownerName: "Catalog Operations (demo owner)",
    updatedAt: "2025-02-14T09:00:00.000Z",
    sourceUrl: "demo://fact-recall/catalog/ax7-entry",
    excerpt: "Estimated shipment timeline: 28 days from order approval.",
    derivedFromDocumentId: "ax7-sales-sheet",
    derivationNote: "The synthetic catalog marks this entry as copied from the sales product sheet."
  },
  {
    id: "ax7-support-faq",
    title: "AX7 Customer Support FAQ",
    ownerId: "demo-owner-support",
    ownerName: "Support Content (demo owner)",
    updatedAt: "2025-03-03T09:00:00.000Z",
    sourceUrl: "demo://fact-recall/support/ax7-faq",
    excerpt: "Plan for about one month between order approval and shipment.",
    derivedFromDocumentId: "ax7-sales-sheet",
    derivationNote: "The synthetic catalog marks this FAQ as based on the sales product sheet."
  },
  {
    id: "ax7-current-spec",
    title: "AX7 Revised Engineering Specification",
    ownerId: "demo-owner-quality",
    ownerName: "Quality Engineering (demo owner)",
    updatedAt: "2025-04-10T09:00:00.000Z",
    sourceUrl: "demo://fact-recall/specifications/ax7-revised",
    excerpt: "Current standard lead time: 6 weeks after an approved order.",
    derivedFromDocumentId: null,
    derivationNote: null
  },
  {
    id: "ax7-warranty-faq",
    title: "AX7 Warranty FAQ",
    ownerId: "demo-owner-support",
    ownerName: "Support Content (demo owner)",
    updatedAt: "2025-04-12T09:00:00.000Z",
    sourceUrl: "demo://fact-recall/support/ax7-warranty",
    excerpt: "The AX7 carries a four-year limited warranty.",
    derivedFromDocumentId: null,
    derivationNote: null
  }
].map((document) => Object.freeze(document)));
