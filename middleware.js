export default function middleware(request) {
  const url = new URL(request.url);
  if (url.hostname === 'adjob-flax.vercel.app') {
    url.hostname = 'koda-marketing-dashboard.vercel.app';
    return Response.redirect(url.toString(), 307);
  }
}

export const config = {
  matcher: '/:path*',
};
