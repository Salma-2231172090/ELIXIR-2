import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const newsletterSubscribers = pgTable("elixir_newsletter_subscribers", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  consentedAt: timestamp("consented_at", { withTimezone: true }).defaultNow().notNull(),
});
