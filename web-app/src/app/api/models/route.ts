import { NextResponse } from "next/server";
import { AVAILABLE_MODELS, getProviderStatus } from "@/lib/ai";

export async function GET() {
  const providers = getProviderStatus();
  const models = AVAILABLE_MODELS.map((m) => ({
    ...m,
    available: providers[m.provider],
  }));

  return NextResponse.json({
    providers,
    models,
  });
}
