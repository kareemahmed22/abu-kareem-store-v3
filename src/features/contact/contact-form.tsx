"use client";

import { type FormEvent, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { shopWhatsappHref } from "@/lib/whatsapp";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { services } from "@/features/services/services";

import {
  type ContactErrors,
  type ContactField,
  type ContactValues,
  contactTopics,
  validateContact,
} from "./schema";

const fieldOrder: ContactField[] = ["name", "phone", "topic", "service", "message"];
const subscribe = () => () => {};

function Field({
  name,
  label,
  error,
  children,
}: {
  name: ContactField;
  label: string;
  error?: string;
  children: (props: {
    id: string;
    name: ContactField;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
    "aria-required": boolean;
  }) => ReactNode;
}) {
  const id = `contact-${name}`;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        name,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? errorId : undefined,
        "aria-required": true,
      })}
      {error && (
        <p id={errorId} className="text-sm font-bold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Validates, then opens WhatsApp with the request prefilled for the shop.
 * Nothing is stored on the site. Submit stays disabled until hydration so
 * details never land in the URL.
 */
export function ContactForm({ defaults }: { defaults: { topic: string; service: string } }) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  // Static previews cannot read searchParams on the server, so honour
  // ?service= / ?topic= links in the browser too.
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  const params = new URLSearchParams(search);
  const urlService = services.find(({ id }) => id === params.get("service"))?.id ?? "";
  const urlTopic = contactTopics.find(({ value }) => value === params.get("topic"))?.value ?? "";
  const [topicOverride, setTopic] = useState<string | null>(null);
  const [serviceOverride, setService] = useState<string | null>(null);
  const topic = topicOverride ?? (defaults.topic || (urlService ? "service" : urlTopic));
  const service = serviceOverride ?? (defaults.service || urlService);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [checked, setChecked] = useState(false);

  // The browser jumps to `#contact-form` while the loading skeleton is still
  // showing, so repeat the jump once the real form is on screen.
  useEffect(() => {
    if (window.location.hash === "#contact-form") {
      document.getElementById("contact-form")?.scrollIntoView();
    }
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values = Object.fromEntries(
      fieldOrder.map((field) => [field, String(data.get(field) ?? "")]),
    ) as ContactValues;

    const nextErrors = validateContact(values);
    setErrors(nextErrors);

    const firstInvalid = fieldOrder.find((field) => nextErrors[field]);
    setChecked(!firstInvalid);
    if (firstInvalid) {
      form.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    const topicLabel = contactTopics.find(({ value }) => value === values.topic)?.label ?? values.topic;
    const serviceLabel = services.find(({ id }) => id === values.service)?.title;
    const lines = [
      "أهلًا محل أبو كريم، عندي طلب من الموقع:",
      `الاسم: ${values.name.trim()}`,
      `رقم الموبايل: ${values.phone.trim()}`,
      `نوع الطلب: ${topicLabel}`,
      ...(serviceLabel ? [`الخدمة: ${serviceLabel}`] : []),
      `التفاصيل: ${values.message.trim()}`,
    ];
    const href = shopWhatsappHref(lines.join("\n"));
    if (href) window.open(href, "_blank", "noopener,noreferrer");
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit}
      onChange={() => setChecked(false)}
      className="flex flex-col gap-4"
    >
      <p className="rounded-2xl border border-signal/60 bg-signal-soft p-4 text-sm font-bold">
        املى البيانات ودوس «ابعت على واتساب»، وهتتفتح لك رسالة جاهزة بطلبك. بياناتك مش بتتحفظ عندنا في الموقع.
      </p>
      <Field name="name" label="اسمك" error={errors.name}>
        {(props) => <Input {...props} autoComplete="name" />}
      </Field>
      <Field name="phone" label="رقم موبايلك" error={errors.phone}>
        {(props) => (
          <Input {...props} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" className="text-end" />
        )}
      </Field>
      <Field name="topic" label="نوع الطلب" error={errors.topic}>
        {(props) => (
          <Select {...props} value={topic} onChange={(event) => setTopic(event.target.value)}>
            <option value="">اختار…</option>
            {contactTopics.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {topic === "service" && (
        <Field name="service" label="الخدمة اللي محتاجها" error={errors.service}>
          {(props) => (
            <Select {...props} value={service} onChange={(event) => setService(event.target.value)}>
              <option value="">اختار…</option>
              {services.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field name="message" label="قولنا محتاج إيه بالظبط" error={errors.message}>
        {(props) => <Textarea {...props} maxLength={1000} />}
      </Field>
      <Button type="submit" size="lg" variant="whatsapp" disabled={!hydrated}>
        <MessageCircle aria-hidden="true" />
        ابعت على واتساب
      </Button>
      <p role="status" className="font-bold text-primary">
        {checked && "تمام، فتحنا لك واتساب برسالة جاهزة. دوس إرسال هناك عشان طلبك يوصلنا."}
      </p>
    </form>
  );
}
