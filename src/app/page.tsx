import { BookOpen, FileText, LayoutDashboard, Lock, Mountain, Palette, Settings } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="flex min-h-dvh w-full flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-16 items-center justify-between">
          <Link href="#" className="flex items-center gap-2 font-bold" prefetch={false}>
            <Mountain className="h-6 w-6 text-primary" />
            <span className="text-xl font-headline">Next Starter</span>
          </Link>
          <nav>
            <Button asChild>
              <Link href="#features">Get Started</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <section className="w-full py-12 md:py-24 lg:py-32">
          <div className="container grid items-center gap-6 px-4 md:px-6 lg:grid-cols-2 lg:gap-10">
            <div className="space-y-4">
              <h1 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl lg:text-6xl/none font-headline">
                Welcome to your Next.js Starter
              </h1>
              <p className="max-w-[600px] text-muted-foreground md:text-xl">
                A clean and intuitive foundation to kickstart your project, with all the essentials pre-configured.
              </p>
              <div className="flex flex-col gap-2 min-[400px]:flex-row">
                <Button size="lg">Explore</Button>
                <Button size="lg" variant="outline">Learn More</Button>
              </div>
            </div>
            <div className="flex justify-center">
              <Image
                src="https://placehold.co/600x400.png"
                width={600}
                height={400}
                alt="Abstract placeholder image"
                data-ai-hint="abstract geometric"
                className="overflow-hidden rounded-xl object-cover"
              />
            </div>
          </div>
        </section>

        <section id="features" className="w-full bg-muted py-12 md:py-24 lg:py-32">
          <div className="container px-4 md:px-6">
            <div className="flex flex-col items-center justify-center space-y-4 text-center">
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl font-headline">Core Features</h2>
                <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                  Everything you need to hit the ground running on your next project.
                </p>
              </div>
            </div>
            <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 py-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-12">
              <FeatureCard
                icon={<LayoutDashboard className="h-8 w-8" />}
                title="Dashboard"
                description="A pre-built dashboard layout to get started."
              />
              <FeatureCard
                icon={<Settings className="h-8 w-8" />}
                title="Settings"
                description="Manage application and user settings."
              />
              <FeatureCard
                icon={<Lock className="h-8 w-8" />}
                title="Authentication"
                description="User authentication already set up."
              />
              <FeatureCard
                icon={<Palette className="h-8 w-8" />}
                title="Customizable Theme"
                description="Easily adapt the look and feel to your brand."
              />
              <FeatureCard
                icon={<FileText className="h-8 w-8" />}
                title="Example Pages"
                description="A collection of pages to showcase features."
              />
              <FeatureCard
                icon={<BookOpen className="h-8 w-8" />}
                title="Documentation"
                description="Clear documentation for components and structure."
              />
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t">
        <div className="container flex flex-col items-center justify-between gap-4 py-10 md:h-24 md:flex-row md:py-0">
          <div className="flex flex-col items-center gap-4 px-8 md:flex-row md:gap-2 md:px-0">
            <Mountain className="h-6 w-6 text-primary" />
            <p className="text-center text-sm leading-loose text-muted-foreground md:text-left">
              © {new Date().getFullYear()} Next Starter.
            </p>
          </div>
          <nav className="flex gap-4 sm:ml-auto sm:gap-6">
            <Link href="#" className="text-sm hover:underline underline-offset-4" prefetch={false}>
              Terms
            </Link>
            <Link href="#" className="text-sm hover:underline underline-offset-4" prefetch={false}>
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode, title: string, description: string }) {
  return (
    <div className="grid gap-2 text-center md:text-left">
        <div className="mx-auto md:mx-0 w-fit rounded-lg bg-primary/10 p-3 text-primary">{icon}</div>
        <h3 className="text-xl font-bold">{title}</h3>
        <p className="text-muted-foreground">{description}</p>
    </div>
  );
}
