'use client';

import {useEffect, useRef, useState} from 'react';
import FormProtection from './FormProtection';
import styles from './EnquiryForm.module.css';

const configs = {
  general: {
    title: 'What are you making?',
    intro: 'Tell us what you’ve got so far and what you’d like to leave with. A few lines are enough.'
  },
  project: {
    title: 'Plan a project',
    intro: 'Making an EP, album or funded project? Tell us where you’re starting and what you need at the end. We’ll help plan the sessions around your budget and deadline.'
  },
  production: {
    title: 'Discuss music production',
    intro: 'Tell us about the voice note, beat or demo you keep coming back to. We’ll work out the arrangement, instruments and studio time with you, then quote for the project.'
  },
  mixing: {
    title: 'Mixing & Studio Finish',
    intro: 'Want another pass at the vocal or a final edit after the session? Tell us what you’d change. We’ll agree the work and the cost before we start.'
  },
  'bespoke-production': {
    title: 'Bespoke production',
    intro: 'Tell us about your idea and what you’d like to hear in the finished production.'
  },
  'call-request': {
    title: 'Talk to the studio',
    intro: 'Tell us a little about your project and how you’d like us to get in touch.'
  },
  'podcast-recording': {
    title: 'Podcast recording',
    intro: 'Tell us about your show, how many people you’re recording and when you’d like to come in.'
  },
  'audiobook-voiceover': {
    title: 'Audiobooks & voiceover',
    intro: 'Tell us about your script and how you’d like it to sound. We’ll help you plan the recording.'
  },
  'audiobook-podcast': {
    title: 'Podcasts & spoken word',
    intro: 'Tell us about your project and we’ll recommend a setup.'
  }
};

export default function EnquiryForm({type = 'general', wantsCall: initialWantsCall = false}) {
  const c = configs[type] || configs.general;
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');
  const [wantsCall, setWantsCall] = useState(initialWantsCall || type === 'call-request');
  const confirmation = useRef(null);

  useEffect(() => {
    if (state === 'done') confirmation.current?.focus();
  }, [state]);

  async function submit(e) {
    e.preventDefault();
    if (state === 'sending') return;
    const f = Object.fromEntries(new FormData(e.currentTarget));
    f.enquiry_type = type;
    f.recurring_project = f.recurring_project === 'on';
    if (wantsCall) {
      f.preferred_call_time = f.preferred_call_time || 'Any time';
    } else {
      delete f.preferred_call_time;
      f.phone = '';
    }
    delete f.wants_call;
    setState('sending');
    try {
      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify(f)
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        setState('done');
      } else {
        setMessage(result.error || 'We couldn’t send your enquiry. Please try again.');
        setState('error');
      }
    } catch {
      setMessage('Please check your connection and try again.');
      setState('error');
    }
  }

  if (state === 'done') return (
    <div className={`enquirySuccess ${styles.success}`} tabIndex={-1} ref={confirmation} role="status">
      <p className="eyebrow">Enquiry received</p>
      <h1>Thanks, we’ve got your brief.</h1>
      <p>{wantsCall ? 'We’ll call you on the number you provided.' : 'We’ll reply by email.'}</p>
      <a href="https://instagram.com/silkcrayon" target="_blank" rel="noreferrer">See what’s happening at @silkcrayon ↗</a>
    </div>
  );

  const podcast = type === 'podcast-recording' || type === 'audiobook-podcast';
  const spoken = type === 'audiobook-voiceover' || type === 'audiobook-podcast';
  const music = type === 'production';
  const project = type === 'project';
  const showBudget = project || type === 'bespoke-production';

  return <form className={`enquiryForm ${styles.form}`} onSubmit={submit} aria-busy={state === 'sending'}>
    <FormProtection/>
    <div className={styles.intro}>
      <p className="eyebrow">Enquire</p>
      <h1>{c.title}</h1>
      <p>{c.intro}</p>
    </div>
    {podcast && <div className="pricingSplitNotice">
      <b>Recording and post-production are separate.</b>
      <span>Your recording quote covers studio time, an engineer and organised raw audio. We quote separately for editing, mixing, mastering, episode assembly and video editing.</span>
    </div>}
    <div className={`enquiryGrid ${styles.fields}`}>
      <label>Your name (required)<input name="full_name" autoComplete="name" maxLength={120} required/></label>
      <label>Email (required)<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
      <label className="wide">What would you like help with? (required)
        <textarea name="project_details" required rows={4} maxLength={4000}/>
      </label>
      <label className="check wide">
        <input type="checkbox" name="wants_call" checked={wantsCall} disabled={state === 'sending'}
          onChange={e => setWantsCall(e.target.checked)}/>
        <span>I’d prefer a call</span>
      </label>
      {wantsCall && <>
        <label>Mobile number (required for a callback)
          <input name="phone" type="tel" autoComplete="tel" required={wantsCall}/>
        </label>
        <label>Best time to call (optional)
          <select name="preferred_call_time" defaultValue="">
            <option value="">No preference</option>
            <option>Morning</option><option>Afternoon</option><option>Evening</option>
          </select>
        </label>
      </>}
    </div>
    <details className={styles.details} onInvalidCapture={event => { event.currentTarget.open = true; }}>
      <summary>Add project details <span>(optional)</span></summary>
      <p>{project
        ? 'If you know the dates, budget, instruments or number of tracks, add them here. If you’re still working it out, leave this section blank.'
        : 'Share what you know and leave the rest blank.'}</p>
      <div className={`enquiryGrid ${styles.fields}`}>
        <label>Artist or company name<input name="artist_or_company"/></label>
        {podcast&&<>
          <label>Project type<select name="project_type" defaultValue="Podcast"><option>Podcast</option>{spoken&&<><option>Audiobook</option><option>Voiceover</option><option>Other spoken word</option></>}</select></label>
          <label>Number of speakers<input name="speakers" type="number" min="1" step="1"/></label>
          <label>Number of episodes<input name="episode_count" type="number" min="1" step="1"/></label>
          <label>Approx. episode length (minutes)<input name="episode_length_minutes" type="number" min="1" step="1"/></label>
          <label>Estimated recording hours<input name="recording_hours" type="number" min="0.5" step="0.5"/></label>
          <label>Video required?<select name="video_required"><option>Not sure</option><option>Yes</option><option>No</option></select></label>
          <label>Post-production needed?<select name="editing_required"><option>Not sure</option><option value="Yes">Yes — editing / mixing / mastering</option><option value="No">No — recording files only</option></select><small>Charged separately from the recording session.</small></label>
          <label>Target recording dates<input name="target_dates" placeholder="e.g. late September + late October"/></label>
          <label className="check"><input type="checkbox" name="recurring_project"/><span>Likely to be an ongoing / recurring project</span></label>
        </>}
        {type==='audiobook-voiceover'&&<>
          <label>Project type<select name="project_type" defaultValue=""><option value="">Not sure yet</option><option>Audiobook</option><option>Voiceover</option><option>Other spoken word</option></select></label>
          <label>Approx. word count / runtime<input name="word_count_runtime"/></label>
          <label>Number of speakers<input name="speakers" type="number" min="1" step="1"/></label>
          <label>Post-production needed?<select name="editing_required"><option>Not sure</option><option value="Yes">Yes — editing / mixing / mastering</option><option value="No">No — recording files only</option></select><small>Charged separately from the recording session.</small></label>
        </>}
        {type==='mixing'&&<>
          <label>Number of tracks<input name="track_count"/></label>
          <label>Stems ready?<select name="stems_available" defaultValue="Not sure"><option>Yes</option><option>No</option><option>Not sure</option></select></label>
          <label>Reference tracks<input name="reference_tracks" placeholder="Artist / song names or links"/></label>
        </>}
        {type==='bespoke-production'&&<>
          <label>Genre / style<input name="project_type"/></label>
        </>}
        {music&&<>
          <label>Project type<select name="project_type" defaultValue="Not sure yet"><option>Single</option><option>EP</option><option>Album</option><option>Demo</option><option>Not sure yet</option></select></label>
          <label>How many songs?<input name="track_count" placeholder="e.g. 3, or not sure yet"/></label>
          <label>Mixing &amp; mastering needed?<select name="editing_required"><option>Not sure</option><option value="Yes">Yes — mix and master</option><option value="No">No — recording files only</option></select><small>Quoted separately from studio time.</small></label>
        </>}
        {project&&<>
          <label>Project type<select name="project_type" defaultValue="Not sure yet"><option>Single</option><option>EP</option><option>Album</option><option>Mixtape</option><option>Film / video project</option><option>Live session</option><option>Something else</option><option>Not sure yet</option></select></label>
          <label>How many songs / episodes?<input name="track_count" placeholder="e.g. 4, or not sure yet"/></label>
          <label className="wide">What do you want to walk away with?<input name="deliverables" placeholder="e.g. three mixed and mastered tracks, plus a live video"/></label>
          <label>Instruments to record<input name="instruments" placeholder="e.g. keys, bass, guitar, vocals"/></label>
          <label>How many people in the room?<input name="people_count" type="number" min="1" step="1"/></label>
          <label>How would you like to record?<select name="session_format"><option>Not sure</option><option>Live together as a band</option><option>Layered one at a time</option><option>A mix of both</option></select></label>
          <label>Do you need us to provide an engineer?<select name="engineer_required"><option>Not sure</option><option value="Yes">Yes please</option><option value="No">No — bringing our own</option></select></label>
          <label>Mixing &amp; mastering needed?<select name="editing_required"><option>Not sure</option><option value="Yes">Yes — mix and master</option><option value="No">No — recording files only</option></select><small>Quoted separately from studio time.</small></label>
          <label>Filming / video?<select name="video_required"><option>Not sure</option><option>Yes</option><option>No</option></select></label>
          <label className="wide">Who else is involved?<input name="collaborators" placeholder="e.g. session drummer, producer, videographer — or just us"/></label>
          <label>Reference tracks<input name="reference_tracks" placeholder="Artist / song names or links"/></label>
          <label>Target recording dates<input name="target_dates" placeholder="e.g. late November, or once funding lands"/></label>
          <label className="check"><input type="checkbox" name="recurring_project"/><span>Likely to be an ongoing / recurring project</span></label>
        </>}
        {showBudget&&<>
          <div className={`wide ${styles.budget}`}>
            <h2>Budget</h2>
            <p>Tell us how much you can put towards studio time so we can plan around your other costs.</p>
          </div>
          <label>Total project budget<select name="budget_range" defaultValue=""><option value="">Not sure — help me work it out</option><option>Under £500</option><option>£500–£1,500</option><option>£1,500–£3,000</option><option>£3,000–£6,000</option><option>£6,000–£12,000</option><option>£12,000+</option></select></label>
          <label>Of that, available for studio services<select name="studio_budget_range" defaultValue=""><option value="">Not sure yet</option><option>Under £500</option><option>£500–£1,500</option><option>£1,500–£3,000</option><option>£3,000–£6,000</option><option>£6,000+</option><option value="All of it">All of it — studio is the only cost</option></select><small>Recording, engineering, mixing, mastering.</small></label>
          <label className="wide">What else does the budget need to cover?<input name="budget_covers" placeholder="e.g. paying musicians, filming, artwork, PR, distribution"/></label>
        </>}
        {type!=='call-request'&&!podcast&&!project&&<label>Desired deadline<input name="deadline"/></label>}
        {project&&<label>Funding or release deadline<input name="deadline" placeholder="e.g. funding must be spent by March"/></label>}
      </div>
    </details>
    <button type="submit" className="button primary" disabled={state === 'sending'}>
      {state === 'sending' ? 'Sending…' : 'Send enquiry'}
    </button>
    {state === 'error' && <p className="formError" role="alert">{message}</p>}
    {project && <p className={styles.alternatives}>
      Know how much time you need? <a href="/booking">Book a session</a>. Already recorded? <a href="/mix-request">Send a rough mix</a>.
    </p>}
  </form>
}
