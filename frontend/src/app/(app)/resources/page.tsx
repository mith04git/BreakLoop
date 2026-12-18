import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  ExternalLink,
  LifeBuoy,
  PhoneCall,
  Stethoscope,
} from "lucide-react";
import { SafetyNotice } from "@/components/safety-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Cessation Resources",
  description:
    "Authoritative smoking cessation guidelines, verified quitlines, and counseling resources.",
};

const VERIFIED_QUITLINES = [
  {
    region: "India",
    service: "National Tobacco Quitline Services (NTQLS)",
    number: "1800-11-2356",
    telHref: "tel:1800112356",
    details:
      "Toll-free multilingual telephonic counseling provided by the Ministry of Health and Family Welfare, Government of India.",
  },
  {
    region: "United States",
    service: "National Tobacco Quitline Network",
    number: "1-800-QUIT-NOW (1-800-784-8669)",
    telHref: "tel:18007848669",
    details:
      "Free, confidential coaching funded by NCI/CDC that connects callers to state cessation support services.",
  },
  {
    region: "United Kingdom (England)",
    service: "NHS Smokefree National Helpline",
    number: "0300 123 1044",
    telHref: "tel:03001231044",
    details:
      "Free NHS Smokefree expert support in England. Scotland, Wales, and Northern Ireland operate separate regional NHS quitlines.",
  },
];

const TREATMENT_CATEGORIES = [
  {
    title: "Behavioral Counseling & Quitlines",
    description:
      "Structured one-on-one, group, or telephone counseling helps identify smoking triggers, build coping routines, and navigate social or stress cues.",
  },
  {
    title: "Nicotine Replacement Options (Educational Overview)",
    description:
      "Patches, gums, lozenges, inhalers, or nasal sprays are widely used evidence-informed cessation aids. Discuss suitability and usage directly with a pharmacist or clinician.",
  },
  {
    title: "Non-Nicotine Prescription Options",
    description:
      "Licensed clinicians can advise whether prescription cessation therapies are appropriate based on your medical history, potential side effects, and preferences.",
  },
];

export default function ResourcesPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-teal dark:text-mint">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              Professional Cessation Resources
            </h1>
            <p className="text-sm text-muted-foreground">
              Authoritative clinical guidelines, verified quitlines, and
              evidence-informed support options.
            </p>
          </div>
        </div>
        <Button asChild variant="teal" size="sm">
          <Link href="/craving-rescue">
            <LifeBuoy className="h-4 w-4" aria-hidden="true" />
            Open Craving Rescue
          </Link>
        </Button>
      </div>

      {/* Authoritative Global & National Guidelines */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <Badge variant="mint" className="w-fit">
              Global Clinical Guideline
            </Badge>
            <CardTitle className="mt-2 text-lg">
              WHO Clinical Treatment Guideline for Tobacco Cessation
            </CardTitle>
            <CardDescription>
              World Health Organization evidence-based recommendations covering
              behavioral interventions and pharmacological support options for
              adults quitting tobacco.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <a
                href="https://www.who.int/publications/i/item/9789240096431"
                target="_blank"
                rel="noopener noreferrer"
              >
                Read WHO Guideline
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Badge variant="teal" className="w-fit">
              Public Cessation Toolkit
            </Badge>
            <CardTitle className="mt-2 text-lg">Smokefree.gov</CardTitle>
            <CardDescription>
              Evidence-informed quit tools, trigger guides, text-support
              programs, and practical cessation resources maintained by the U.S.
              National Cancer Institute.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <a
                href="https://smokefree.gov/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Visit Smokefree.gov
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Verified Regional Quitlines */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-forest dark:text-mint">
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <CardTitle className="text-lg">Verified Regional Quitlines</CardTitle>
          </div>
          <CardDescription>
            Confidential phone counseling staffed by trained tobacco cessation
            specialists. If your country is not listed, check your national
            ministry of health directory.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {VERIFIED_QUITLINES.map((line) => (
            <div
              key={line.region}
              className="flex flex-col justify-between rounded-2xl border border-border bg-background/60 p-4"
            >
              <div className="space-y-1.5">
                <Badge variant="outline" className="text-[11px]">
                  {line.region}
                </Badge>
                <p className="text-sm font-semibold text-foreground">
                  {line.service}
                </p>
                <p className="font-mono text-base font-semibold text-teal dark:text-mint">
                  {line.number}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {line.details}
                </p>
              </div>
              <div className="mt-4">
                <Button asChild variant="secondary" size="sm" className="w-full">
                  <a href={line.telHref}>Call {line.region} Quitline</a>
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Counseling & Treatment Overview (Non-Prescriptive) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-forest dark:text-mint">
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
            <CardTitle className="text-lg">
              Evidence-Informed Cessation Support Options
            </CardTitle>
          </div>
          <CardDescription>
            Combining behavioral strategies with professional guidance often
            improves comfort during nicotine withdrawal. BreakLoop does not
            prescribe medications or recommend specific dosages.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {TREATMENT_CATEGORIES.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-border bg-background/60 p-4"
            >
              <p className="text-sm font-semibold text-foreground">
                {item.title}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <SafetyNotice
        title="Non-prescriptive medical boundary"
        message="BreakLoop shares educational cessation resources only and never prescribes medication, dosing schedules, or individualized medical treatment. Always consult a licensed doctor or pharmacist before starting or changing cessation medications."
      />
    </div>
  );
}
