import packageJson from '../../package.json';
import { appVersionFromPackage, buildStatusResponse } from '../lib/status.ts';
import type { PagesContext } from '../types.ts';

const APP_VERSION = appVersionFromPackage(packageJson);

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return buildStatusResponse(context.env, APP_VERSION);
}

export async function onRequestHead(context: PagesContext): Promise<Response> {
  const response = await buildStatusResponse(context.env, APP_VERSION);
  return new Response(null, { status: response.status, headers: response.headers });
}
