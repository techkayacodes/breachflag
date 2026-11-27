import { NextResponse } from "next/server";
export function middleware(req) { if (!req.cookies.get("token")) return NextResponse.redirect(new URL("/login", req.url)); }
