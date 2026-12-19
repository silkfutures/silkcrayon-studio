import { publicMetadata } from "../../lib/publicMetadata";
import SiteHeader from '../../components/SiteHeader';
import EnquiryForm from '../../components/EnquiryForm';

export const metadata = publicMetadata(
  "/plan-a-project",
  "Plan an EP or Album in Cardiff",
  "Tell us what you’re making, where it stands and what you need at the end. Share dates and a budget if you have them and we’ll help plan the sessions."
);

export default function Page(){
 return <main className="marketingSite enquiryPage"><SiteHeader/><section className="section"><div className="container"><EnquiryForm type="project"/></div></section></main>;
}
