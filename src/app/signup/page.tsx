'use client';

import * as React from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { StudentSignupForm } from '@/components/auth/StudentSignupForm';

export default function StudentSignupPage() {
  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <StudentSignupForm />
      </main>
      <Footer />
    </div>
  );
}
