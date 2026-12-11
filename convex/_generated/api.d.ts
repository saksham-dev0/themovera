/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as careers from "../careers.js";
import type * as crm_accounts from "../crm/accounts.js";
import type * as crm_auth from "../crm/auth.js";
import type * as crm_authNode from "../crm/authNode.js";
import type * as crm_crews from "../crm/crews.js";
import type * as crm_followUps from "../crm/followUps.js";
import type * as crm_invoiceEmail from "../crm/invoiceEmail.js";
import type * as crm_invoicePdf from "../crm/invoicePdf.js";
import type * as crm_jobInvoices from "../crm/jobInvoices.js";
import type * as crm_jobs from "../crm/jobs.js";
import type * as crm_leads from "../crm/leads.js";
import type * as crm_overview from "../crm/overview.js";
import type * as crm_payoutSync from "../crm/payoutSync.js";
import type * as crm_quotations from "../crm/quotations.js";
import type * as crm_quoteEmail from "../crm/quoteEmail.js";
import type * as crm_quotePdf from "../crm/quotePdf.js";
import type * as crm_session from "../crm/session.js";
import type * as crons from "../crons.js";
import type * as emails from "../emails.js";
import type * as feedback from "../feedback.js";
import type * as grievances from "../grievances.js";
import type * as http from "../http.js";
import type * as quotes from "../quotes.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  careers: typeof careers;
  "crm/accounts": typeof crm_accounts;
  "crm/auth": typeof crm_auth;
  "crm/authNode": typeof crm_authNode;
  "crm/crews": typeof crm_crews;
  "crm/followUps": typeof crm_followUps;
  "crm/invoiceEmail": typeof crm_invoiceEmail;
  "crm/invoicePdf": typeof crm_invoicePdf;
  "crm/jobInvoices": typeof crm_jobInvoices;
  "crm/jobs": typeof crm_jobs;
  "crm/leads": typeof crm_leads;
  "crm/overview": typeof crm_overview;
  "crm/payoutSync": typeof crm_payoutSync;
  "crm/quotations": typeof crm_quotations;
  "crm/quoteEmail": typeof crm_quoteEmail;
  "crm/quotePdf": typeof crm_quotePdf;
  "crm/session": typeof crm_session;
  crons: typeof crons;
  emails: typeof emails;
  feedback: typeof feedback;
  grievances: typeof grievances;
  http: typeof http;
  quotes: typeof quotes;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
