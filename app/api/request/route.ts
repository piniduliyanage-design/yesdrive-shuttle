import { supabase } from "@/lib/supabase";
import { NextResponse } from "next/server";

export async function POST(req: Request) {

  const body = await req.json();
  const { name, terminal, passengers, phone } = body;

  const { data, error } = await supabase
    .from("pickup_requests")
    .insert([
      {
        customer_name: name,
        terminal: terminal,
        passengers: passengers,
        phone: phone,
        status: "waiting"
      }
    ]);

  if (error) {
    console.error("Database error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}