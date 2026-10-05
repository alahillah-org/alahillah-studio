"use client";

import { formatAed, formatDate } from "@alahillah/i18n";
import {
  Badge,
  Bdi,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FLIP_IN_RTL,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Switch,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
  useUiLocale,
} from "@alahillah/ui";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

// Fixed sample data, so screenshots never change with the clock.
const PHONE = "+971 4 123 4567";
const EMAIL = "hello@brightclean.ae";
const SKU = "CLN-2041";
const REQUESTS = [
  { customer: "customer1", service: "cleaning", amount: 450, date: "2026-09-28T10:30:00+04:00" },
  {
    customer: "customer2",
    service: "maintenance",
    amount: 1250.5,
    date: "2026-10-01T15:00:00+04:00",
  },
] as const;
const SERVICES = ["cleaning", "maintenance", "pestControl"] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t pt-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Every UI kit component in the page's language (studio /dev/ui/<locale>). */
export function Gallery() {
  const t = useTranslations("studio.devUi");
  const { locale } = useUiLocale();

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </header>

      <Section title={t("sections.buttons")}>
        <div className="flex flex-wrap gap-3">
          <Button>{t("buttons.primary")}</Button>
          <Button variant="secondary">{t("buttons.secondary")}</Button>
          <Button variant="outline">{t("buttons.outline")}</Button>
          <Button variant="ghost">{t("buttons.ghost")}</Button>
          <Button variant="destructive">{t("buttons.destructive")}</Button>
          <Button variant="link">{t("buttons.link")}</Button>
          <Button disabled>{t("buttons.disabled")}</Button>
        </div>
      </Section>

      <Section title={t("sections.forms")}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="business-name">{t("fields.name.label")}</FieldLabel>
            <Input
              id="business-name"
              placeholder={t("fields.name.placeholder")}
              aria-describedby="business-name-description"
            />
            <FieldDescription id="business-name-description">
              {t("fields.name.description")}
            </FieldDescription>
          </Field>
          <Field data-invalid>
            <FieldLabel htmlFor="email">{t("fields.email.label")}</FieldLabel>
            <Input
              id="email"
              type="email"
              dir="ltr"
              defaultValue="fatima@example"
              aria-invalid
              aria-describedby="email-error"
            />
            <FieldError id="email-error">{t("fields.email.error")}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="notes">{t("fields.notes.label")}</FieldLabel>
            <Textarea id="notes" placeholder={t("fields.notes.placeholder")} />
          </Field>
        </FieldGroup>
      </Section>

      <Section title={t("sections.choices")}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="service">{t("choices.service.label")}</FieldLabel>
            <Select>
              <SelectTrigger id="service" className="w-full max-w-xs">
                <SelectValue placeholder={t("choices.service.placeholder")} />
              </SelectTrigger>
              <SelectContent>
                {SERVICES.map((service) => (
                  <SelectItem key={service} value={service}>
                    {t(`choices.service.${service}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="contact-consent" />
            <FieldLabel htmlFor="contact-consent">{t("choices.contactConsent")}</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Switch id="email-alerts" defaultChecked />
            <FieldLabel htmlFor="email-alerts">{t("choices.emailAlerts")}</FieldLabel>
          </Field>
        </FieldGroup>
      </Section>

      <Section title={t("sections.overlays")}>
        <div className="flex flex-wrap gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="destructive">{t("dialog.open")}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("dialog.title")}</DialogTitle>
                <DialogDescription>{t("dialog.description")}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{t("dialog.cancel")}</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button variant="destructive">{t("dialog.confirm")}</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          {(["start", "end"] as const).map((side) => (
            <Sheet key={side}>
              <SheetTrigger asChild>
                <Button variant="outline">
                  {t(side === "start" ? "sheet.openStart" : "sheet.openEnd")}
                </Button>
              </SheetTrigger>
              <SheetContent side={side}>
                <SheetHeader>
                  <SheetTitle>{t("sheet.title")}</SheetTitle>
                  <SheetDescription>{t("sheet.description")}</SheetDescription>
                </SheetHeader>
                <SheetFooter>
                  <SheetClose asChild>
                    <Button>{t("sheet.apply")}</Button>
                  </SheetClose>
                </SheetFooter>
              </SheetContent>
            </Sheet>
          ))}
        </div>
      </Section>

      <Section title={t("sections.tabs")}>
        <Tabs defaultValue="new">
          <TabsList aria-label={t("tabs.label")}>
            <TabsTrigger value="new">{t("tabs.new")}</TabsTrigger>
            <TabsTrigger value="inProgress">{t("tabs.inProgress")}</TabsTrigger>
            <TabsTrigger value="done">{t("tabs.done")}</TabsTrigger>
          </TabsList>
          <TabsContent value="new">{t("tabs.newBody", { count: 3 })}</TabsContent>
          <TabsContent value="inProgress">{t("tabs.inProgressBody")}</TabsContent>
          <TabsContent value="done">{t("tabs.doneBody")}</TabsContent>
        </Tabs>
      </Section>

      <Section title={t("sections.feedback")}>
        <div>
          <Button
            variant="outline"
            onClick={() => toast.success(t("toast.title"), { description: t("toast.description") })}
          >
            {t("toast.show")}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>{t("badges.new")}</Badge>
          <Badge variant="secondary">{t("badges.draft")}</Badge>
          <Badge variant="outline">{t("badges.published")}</Badge>
          <Badge variant="destructive">{t("badges.hidden")}</Badge>
        </div>
      </Section>

      <Section title={t("sections.data")}>
        <Card className="max-w-sm">
          <CardHeader>
            <CardTitle>{t("card.title")}</CardTitle>
            <CardDescription>{t("card.description")}</CardDescription>
            <CardAction>
              <Badge variant="secondary">{t("badges.published")}</Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            {t("card.price")} <Bdi dir="auto">{formatAed(450, locale)}</Bdi>
          </CardContent>
          <CardFooter>
            <Button>{t("card.action")}</Button>
          </CardFooter>
        </Card>
        <Table>
          <TableCaption>{t("table.caption")}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t("table.customer")}</TableHead>
              <TableHead>{t("table.service")}</TableHead>
              <TableHead className="text-end">{t("table.amount")}</TableHead>
              <TableHead>{t("table.date")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {REQUESTS.map((request) => (
              <TableRow key={request.customer}>
                <TableCell>{t(`table.${request.customer}`)}</TableCell>
                <TableCell>{t(`choices.service.${request.service}`)}</TableCell>
                <TableCell className="text-end">
                  <Bdi dir="auto">{formatAed(request.amount, locale)}</Bdi>
                </TableCell>
                <TableCell>{formatDate(new Date(request.date), locale)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <Section title={t("sections.text")}>
        <p>
          {t.rich("text.callUs", {
            phone: () => <Bdi>{PHONE}</Bdi>,
            email: () => <Bdi>{EMAIL}</Bdi>,
          })}
        </p>
        <p>{t.rich("text.sku", { sku: () => <Bdi>{SKU}</Bdi> })}</p>
        <p className="text-muted-foreground">{t("text.iconNote")}</p>
        <div className="flex gap-3">
          <Button variant="outline">
            <ChevronLeftIcon data-icon="inline-start" className={FLIP_IN_RTL} />
            {t("text.previous")}
          </Button>
          <Button variant="outline">
            {t("text.next")}
            <ChevronRightIcon data-icon="inline-end" className={FLIP_IN_RTL} />
          </Button>
        </div>
      </Section>
    </main>
  );
}
