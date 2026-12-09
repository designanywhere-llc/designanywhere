import { useState, useEffect, useRef, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, Wrench, Box, Settings, Layers, Database, Factory, ChevronDown, LayoutDashboard, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MotionMedia } from "@/components/motion-media";
import { ProductsSection } from "@/components/products-section";
import { ResponsiveImage } from "@/components/responsive-image";
import { serviceCatalog } from "@/content/services";
import { CARD_IMAGE_SIZES, HERO_IMAGE_SIZES, INTRO_IMAGE_SIZES } from "@/lib/imageMeta";
import { publicUrl, serviceImageUrls } from "@/lib/publicUrl";
import { motionSlots, realWorkFiles, type MotionSlot, type ServiceId } from "@/lib/motionMedia";

const CYCLE_MS = 3000;
const FADE_MS = 1000;

type Service = {
  id: ServiceId;
  title: string;
  description: string;
  images: string[];
  icon: typeof Box;
  motion?: MotionSlot;
};

const serviceMedia: Record<ServiceId, { icon: typeof Box; motion?: MotionSlot }> = {
  "product-design": { icon: Box, motion: motionSlots.productDesign },
  "prototype-dfm": { icon: Layers },
  "machine-tooling": { icon: Wrench, motion: motionSlots.machineTooling },
  "cad-3d-modeling": { icon: Settings, motion: motionSlots.cad3d },
  "pdm-plm": { icon: Database },
  "manufacturing-consultation": { icon: Factory },
};

const services: Service[] = serviceCatalog.map((service) => ({
  ...service,
  images: serviceImageUrls(service.id, realWorkFiles[service.id]),
  icon: serviceMedia[service.id].icon,
  motion: serviceMedia[service.id].motion,
}));

function ServiceCardFrame({
  service,
  media,
  onMouseEnter,
  onMouseLeave,
}: {
  service: Service;
  media: ReactNode;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) {
  const Icon = service.icon;
  return (
    <div
      data-testid={`card-service-${service.id}`}
      className="group rounded-xl overflow-hidden bg-white border border-slate-200 shadow-sm hover-elevate transition-all duration-300"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="relative h-52 overflow-hidden">
        {media}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/50 to-transparent" style={{ zIndex: 3 }} />
        <div className="pointer-events-none absolute bottom-3 left-4" style={{ zIndex: 4 }}>
          <div className="bg-blue-600/90 backdrop-blur-sm p-2 rounded-lg">
            <Icon className="w-5 h-5 text-white" />
          </div>
        </div>
      </div>
      <div className="p-6">
        <h3 className="text-lg font-bold text-slate-900 mb-2 group-hover:text-blue-700 transition-colors">
          {service.title}
        </h3>
        <p className="text-slate-500 text-sm leading-relaxed">
          {service.description}
        </p>
      </div>
    </div>
  );
}

function MotionServiceCard({ service }: { service: Service }) {
  const motion = service.motion;
  if (!motion) return null;
  return (
    <ServiceCardFrame
      service={service}
      media={
        <MotionMedia
          testId={`motion-${service.id}`}
          videoSrc={publicUrl(motion.video)}
          mobileVideoSrc={motion.mobileVideo ? publicUrl(motion.mobileVideo) : undefined}
          poster={publicUrl(motion.poster)}
          images={service.images}
          loop={motion.loop}
          eager={motion.eager}
          alt={service.title}
          sizes={CARD_IMAGE_SIZES}
        />
      }
    />
  );
}

function CyclingServiceCard({ service }: { service: Service }) {
  const images = service.images;
  const n = images.length;

  // Two-layer crossfade: "front" is always what the user sees, "back" is hidden
  // and preloaded with the upcoming image. We only ever swap visibility — we never
  // change the src of the currently-visible layer, which eliminates the flash.
  const [frontSrc, setFrontSrc] = useState(images[0]);
  const [backSrc, setBackSrc] = useState(images[1 % n]);
  const [frontOnTop, setFrontOnTop] = useState(true);
  const [hovered, setHovered] = useState(false);

  // All mutable cycling state lives in refs so setTimeout callbacks never go stale
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoveredRef = useRef(false);
  const frontOnTopRef = useRef(true);
  const nextIdxRef = useRef(2 % n);
  const imagesRef = useRef(images);
  imagesRef.current = images;

  const cancel = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  // step() is called CYCLE_MS-FADE_MS after the previous swap completes.
  // It swaps layer visibility (starting the CSS cross-fade), then — after the
  // fade — loads the next image into the newly-hidden layer and schedules itself.
  const step = useRef<() => void>(() => {});
  step.current = () => {
    if (!hoveredRef.current) return;
    const imgs = imagesRef.current;

    // Swap which layer is on top — CSS transition handles the actual cross-fade
    const newFrontOnTop = !frontOnTopRef.current;
    frontOnTopRef.current = newFrontOnTop;
    setFrontOnTop(newFrontOnTop);

    // After the cross-fade completes, update the now-hidden layer with the next
    // image so it's preloaded for the upcoming transition. Changing src on a
    // fully-transparent layer causes no visible flash.
    timerRef.current = setTimeout(() => {
      if (!hoveredRef.current) return;
      const ni = nextIdxRef.current;
      nextIdxRef.current = (ni + 1) % imgs.length;

      if (frontOnTopRef.current) {
        // front is visible → update back (hidden)
        setBackSrc(imgs[ni]);
      } else {
        // back is visible → update front (hidden)
        setFrontSrc(imgs[ni]);
      }

      // Schedule the next cross-fade
      timerRef.current = setTimeout(() => step.current(), CYCLE_MS - FADE_MS);
    }, FADE_MS + 100); // +100ms buffer ensures the CSS transition is done
  };

  useEffect(() => {
    hoveredRef.current = hovered;
    if (!hovered) {
      cancel();
      // Reset all state so the card starts from the beginning next hover
      frontOnTopRef.current = true;
      nextIdxRef.current = 2 % imagesRef.current.length;
      setFrontSrc(imagesRef.current[0]);
      setBackSrc(imagesRef.current[1 % imagesRef.current.length]);
      setFrontOnTop(true);
      return;
    }
    // Start the first swap after the user has seen the first image for CYCLE_MS
    timerRef.current = setTimeout(() => step.current(), CYCLE_MS);
    return cancel;
  }, [hovered]);

  // Cleanup on unmount
  useEffect(() => cancel, []);

  const TRANSITION = `opacity ${FADE_MS}ms ease-in-out`;

  return (
    <ServiceCardFrame
      service={service}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      media={
        <>
          <ResponsiveImage
            src={backSrc}
            alt=""
            aria-hidden
            sizes={CARD_IMAGE_SIZES}
            pictureClassName="absolute inset-0"
            className="h-full w-full object-cover"
            style={{ opacity: frontOnTop ? 0 : 1, transition: TRANSITION, zIndex: 1 }}
          />
          <ResponsiveImage
            src={frontSrc}
            alt={service.title}
            sizes={CARD_IMAGE_SIZES}
            pictureClassName="absolute inset-0"
            className="h-full w-full object-cover"
            style={{ opacity: frontOnTop ? 1 : 0, transition: TRANSITION, zIndex: 2 }}
          />
        </>
      }
    />
  );
}

export default function Home() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const scroll = () => document.getElementById(id)?.scrollIntoView();
    scroll();
    const frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      {/* Hero Section */}
      <section className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden bg-slate-900">
        <MotionMedia
          testId="motion-hero"
          videoSrc={publicUrl(motionSlots.hero.video)}
          mobileVideoSrc={publicUrl(motionSlots.hero.mobileVideo)}
          poster={publicUrl(motionSlots.hero.poster)}
          images={motionSlots.hero.images}
          loop={motionSlots.hero.loop}
          eager={motionSlots.hero.eager}
          alt=""
          sizes={HERO_IMAGE_SIZES}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/80 via-slate-900/65 to-slate-900/80" />

        {/* Content — pt-20 keeps the badge clear of the fixed 64px header */}
        <div className="relative z-10 text-center px-6 max-w-4xl mx-auto pt-20">
          <div className="inline-block mb-6">
            <span className="text-sm font-semibold tracking-[0.25em] uppercase text-blue-300 bg-blue-900/40 px-4 py-2 rounded-full border border-blue-400/30">
              Remote Engineering Excellence
            </span>
          </div>
          <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold text-white mb-6 leading-tight">
            About{" "}
            <span className="text-blue-400">Design Anywhere</span>
          </h1>
          <p className="text-lg md:text-xl text-slate-200 mb-10 max-w-2xl mx-auto leading-relaxed">
            Design Anywhere is a premier remote engineering team, offering cutting-edge solutions in mechanical design. We bring expert-level CAD, prototyping, and manufacturing knowledge directly to your project — wherever you are.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link href="/pricing#project-estimator">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-700 text-white border-0 px-8"
                data-testid="button-hero-estimate-project"
              >
                Estimate Your Project
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
            <Link href="/contact">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-700 text-white border-0 px-8"
                data-testid="button-hero-get-in-touch"
              >
                Get in Touch
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
            <a href="#products">
              <Button
                size="lg"
                variant="outline"
                className="border-white/40 text-white bg-white/10 backdrop-blur-sm px-8"
                data-testid="button-hero-our-products"
              >
                Our Products
                <ChevronDown className="ml-2 w-5 h-5" />
              </Button>
            </a>
            <a href="#services">
              <Button
                size="lg"
                variant="outline"
                className="border-white/40 text-white bg-white/10 backdrop-blur-sm px-8"
                data-testid="button-hero-our-services"
              >
                Our Services
                <ChevronDown className="ml-2 w-5 h-5" />
              </Button>
            </a>
          </div>
        </div>

        <a
          href="#products"
          className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2 animate-bounce rounded-full motion-reduce:animate-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          aria-label="Our products"
          data-testid="link-hero-products"
        >
          <ChevronDown className="w-6 h-6 text-white/60" />
        </a>
      </section>

      <ProductsSection />

      {/* Services Section — dark background so "Our Services" reads in white */}
      <section id="services" className="scroll-mt-20 py-24 bg-slate-800">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <span className="text-sm font-semibold tracking-[0.2em] uppercase text-blue-400 mb-3 block">
              What We Do
            </span>
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-4">
              Our Services
            </h2>
            <p className="text-slate-400 max-w-xl mx-auto text-lg">
              End-to-end mechanical engineering solutions from concept to manufacturing-ready designs.
            </p>
          </div>

          <div className="relative mx-auto mb-16 aspect-video max-w-5xl overflow-hidden rounded-2xl border border-slate-700 shadow-2xl">
            <MotionMedia
              testId="motion-services-intro"
              videoSrc={publicUrl(motionSlots.servicesIntro.video)}
              poster={publicUrl(motionSlots.servicesIntro.poster)}
              images={motionSlots.servicesIntro.images}
              loop={motionSlots.servicesIntro.loop}
              eager={motionSlots.servicesIntro.eager}
              alt=""
              sizes={INTRO_IMAGE_SIZES}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {services.map((service) =>
              service.motion ? (
                <MotionServiceCard key={service.id} service={service} />
              ) : (
                <CyclingServiceCard key={service.id} service={service} />
              ),
            )}
          </div>

          <div className="text-center mt-14">
            <Link href="/contact">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-500 text-white border-0 px-10"
                data-testid="button-services-get-in-touch"
              >
                Get in Touch
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Business Systems Section */}
      <section id="business-systems" className="scroll-mt-20 py-24 bg-slate-50" data-testid="section-business-systems">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-14">
            <span className="text-sm font-semibold tracking-[0.2em] uppercase text-blue-600 mb-3 block">
              New Service
            </span>
            <h2 className="text-4xl md:text-5xl font-bold text-slate-900 mb-4">
              Custom Business Systems
            </h2>
            <p className="text-slate-600 max-w-2xl mx-auto text-lg">
              Systems that make your business easy to run and scale. We build a mobile-first operations hub
              around how you actually work, without bloated subscriptions or features you'll never use.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-8" data-testid="card-business-systems-available">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center">
                  <LayoutDashboard className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Available Today</h3>
              </div>
              <ul className="space-y-3">
                {[
                  "Sales pipeline and funnel tracking",
                  "Revenue forecasting",
                  "Project Gantt charts and capacity planning",
                  "People economics: loaded cost and revenue per employee",
                  "Multi-brand profit & loss",
                  "S-corp payroll and quarterly tax prep worksheets (preparation only, not filing)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3 text-slate-700">
                    <Check className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-8" data-testid="card-business-systems-coming">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">In Development</h3>
              </div>
              <ul className="space-y-4">
                {[
                  ["Module toggles", "You decide which sections your business uses, like turning benefits on or off."],
                  ["Role and group permissions", "Managers, HR, and sales each see and edit only the sections you give them."],
                  ["Lean ERP/MRP", "Parts and BOMs, inventory, purchase orders, work orders, and buy/build planning."],
                ].map(([title, desc]) => (
                  <li key={title} className="text-slate-700">
                    <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                      {title}
                      <span className="text-xs font-semibold uppercase tracking-wide text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5">
                        Coming soon
                      </span>
                    </div>
                    <p className="text-sm mt-1">{desc}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="text-center mt-14">
            <p className="text-slate-600 mb-6">
              Want to try it first? An invite-only interactive demo is available on request.
            </p>
            <Link href="/contact">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-500 text-white border-0 px-10"
                data-testid="button-business-systems-request-demo"
              >
                Request a Demo
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Why Choose Us Section */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div>
              <span className="text-sm font-semibold tracking-[0.2em] uppercase text-blue-600 mb-3 block">
                Why Design Anywhere
              </span>
              <h2 className="text-4xl md:text-5xl font-bold text-slate-900 mb-6 leading-tight">
                Engineering Expertise,<br /> Wherever You Are
              </h2>
              <p className="text-slate-500 text-lg leading-relaxed mb-8">
                Our remote team delivers the same precision and quality you'd expect from an on-site engineering department — with the flexibility and efficiency of a modern distributed workflow.
              </p>
              <div className="space-y-5">
                {[
                  { title: "Globally Accessible", description: "Work with world-class engineers regardless of your location" },
                  { title: "CSWP Certified SolidWorks Professional", description: "Professional CAD tools and GD&T expertise for every project" },
                  { title: "Full-Cycle Support", description: "From initial concept through manufacturing-ready deliverables" },
                ].map((item) => (
                  <div key={item.title} className="flex gap-4 items-start">
                    <div className="mt-1 w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-800">{item.title}</p>
                      <p className="text-slate-500 text-sm">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              {[
                { value: "Budget", label: "Friendly Pricing" },
                { value: "12", label: "Years of Experience" },
                { value: "Pro", label: "Service Quality" },
                { value: "6", label: "Core Service Areas" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  data-testid={`stat-${stat.label.toLowerCase().replace(/\s+/g, "-")}`}
                  className="bg-white rounded-xl p-8 border border-slate-100 shadow-sm text-center"
                >
                  <p className="text-4xl font-bold text-blue-600 mb-1">{stat.value}</p>
                  <p className="text-slate-500 text-sm font-medium">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="py-20 bg-slate-100">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-800 mb-4">
            Ready to Bring Your Design to Life?
          </h2>
          <p className="text-slate-600 text-lg mb-8 max-w-xl mx-auto">
            Describe your project for a ballpark, or reach out and we'll talk through the scope. Your final quote follows a free consultation.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link href="/pricing#project-estimator">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-700 text-white border-0 px-10"
                data-testid="button-final-cta-estimate"
              >
                Estimate Your Project
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
            <Link href="/contact">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-700 text-white border-0 px-10"
                data-testid="button-final-cta-get-in-touch"
              >
                Get in Touch
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
