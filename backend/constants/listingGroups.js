// How the listing page turns listings into cards and orders them. The search
// suggestions use the same rules, so they are always the page's first results.

// A doc only joins a project group when it has a projectKey (i.e. projectName
// is set), isn't a resale listing, and has a real BHK count (plots/commercial
// use bhk 0 or no bhk at all). Everything else is grouped under its own _id,
// i.e. it renders as its own single-unit card — it's never dropped.
export const GROUP_KEY_EXPR = {
  $cond: [
    {
      $and: [
        { $ifNull: ['$projectKey', false] },
        { $ne: ['$listingType', 'resale'] },
        { $or: [
          { $gt: ['$bhk', 0] },
          { $and: [{ $eq: ['$bhk', 0] }, { $eq: ['$propertyType', 'Flats/Apartments'] }] }, // 1 RK
        ] },
      ],
    },
    '$projectKey',
    '$_id',
  ],
};

// The unit a card shows first: the cheapest with a price. _id breaks ties.
export const CHEAPEST_UNIT_SORT = { noPrice: 1, price: 1, _id: 1 };
export const NO_PRICE_EXPR = { $cond: [{ $gt: ['$price', 0] }, 0, 1] };

// The default order of cards; lastId = $max(_id) of the group, so it is total.
export const RELEVANCE_SORT = { featured: -1, createdAt: -1, lastId: -1 };
