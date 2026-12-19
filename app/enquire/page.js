import { publicMetadata } from "../../lib/publicMetadata";
import {redirect} from 'next/navigation';
import SiteHeader from '../../components/SiteHeader';import EnquiryForm from '../../components/EnquiryForm';
export const metadata = publicMetadata(
  "/enquire",
  "Ask a Cardiff Studio Engineer",
  "Need help choosing a session? Send a short brief to the studio team or ask for a callback about recording, production or a live setup."
);
export default async function Page({searchParams}){const p=await searchParams;const type=p?.type||'general';if(['podcast-recording','audiobook-podcast'].includes(type))redirect('/services');const wantsCall=p?.call==='1';return <main className="marketingSite enquiryPage"><SiteHeader/><section className="section"><div className="container"><EnquiryForm type={type} wantsCall={wantsCall}/></div></section></main>}
