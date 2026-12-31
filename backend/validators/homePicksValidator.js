// Zod rules for the admin's Home page picks.
import mongoose from 'mongoose';
import { z } from 'zod';
import { HOME_SECTIONS, MAX_PICKS } from '../constants/homeSections.js';

const placeName = z.string().trim().max(100).regex(/^[\p{L}\p{M}\p{N} .,'()&/-]*$/u);
const date = z.iso.datetime().nullish().transform((value) => (value ? new Date(value) : null));

export const homePlaceSchema = z.object({
  section: z.enum(Object.keys(HOME_SECTIONS)),
  city: placeName.min(2),
  area: placeName.default(''),
}).refine(({ section, area }) => area || HOME_SECTIONS[section].cityWide, 'Choose an area: only visitors with an area see this row');

const pickSchema = z.object({
  properties: z.array(z.string().refine((id) => mongoose.isValidObjectId(id))).min(1).max(3),
  startsAt: date,
  endsAt: date,
}).refine(({ startsAt, endsAt }) => !startsAt || !endsAt || startsAt < endsAt, 'The end date must be after the start date');

export const homePicksSchema = homePlaceSchema.and(z.object({
  picks: z.array(pickSchema).max(MAX_PICKS, `At most ${MAX_PICKS} picks`),
  version: z.number().int().min(0),
})).superRefine(({ section, picks }, ctx) => {
  const { group } = HOME_SECTIONS[section];
  if (picks.some(({ properties }) => new Set(properties).size !== group || properties.length !== group)) {
    ctx.addIssue({ code: 'custom', message: group === 1 ? 'Each pick is one property' : `Each comparison needs ${group} different properties` });
  }
  const ids = picks.flatMap(({ properties }) => properties);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'A property is in the list twice' });
});
