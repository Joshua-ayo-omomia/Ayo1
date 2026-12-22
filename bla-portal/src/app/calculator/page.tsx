import { Header, Footer, PageHeader, Container } from '@/components/layout';
import { Calculator } from '@/components/calculator/Calculator';

export const metadata = {
  title: 'Calculator',
  description: 'A quick, accessible calculator for everyday licence and fee estimates.',
};

export default function CalculatorPage() {
  return (
    <>
      <Header currentPath="/calculator" />

      <main className="min-h-screen bg-surface pb-16">
        <PageHeader
          title="Calculator"
          description="A quick, accessible calculator for everyday licence and fee estimates. Type with your keyboard or use the keypad below."
          breadcrumbs={[
            { label: 'Home', href: '/' },
            { label: 'Calculator' },
          ]}
        />

        <Container>
          <Calculator />
          <p className="mt-6 text-[13px] leading-normal text-text-muted">
            This calculator is a general-purpose tool. It does not replace official BLA fee
            schedules or advice.
          </p>
        </Container>
      </main>

      <Footer />
    </>
  );
}
