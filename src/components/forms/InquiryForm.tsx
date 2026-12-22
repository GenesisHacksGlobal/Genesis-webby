import type { FormEvent } from 'react'
import { Field, AgeCheck, Honeypot, PrivacyNote, FormAlert, FormDone } from '../ui/Form'
import { Button } from '../ui/Button'
import { useForm, submitForm, checkEmail, checkPhone, checkUrl, checkAge, compact, focusFirstInvalid } from '../../lib/forms'
import { CONTACT } from '../../data/site'

const COLLAB = ['Co-host a hackathon', 'Run a track or challenge', 'List my event with Genesis', 'Speak, judge or mentor']
const COMPANY = 'Company / brand'
/** api/submit-form.js accepts only these on /contact. */
const ROLES = [COMPANY, 'Student or campus community', 'Organiser of a hackathon', 'Other']

/** Shared by /collaborate and /contact. Same keys as the old site's InquiryForm. */
export function InquiryForm({ kind }: { kind: 'collaborate' | 'contact' }) {
  const isCollab = kind === 'collaborate'
  const f = useForm({ name: '', email: '', organization: '', phone: '', role: isCollab ? COLLAB[0] : '', website: '', message: '', age: false, honey: '' })
  const v = f.values
  // Everyone but a company confirms their age. On /contact that waits until they say who they are.
  const asksAge = isCollab || (v.role !== '' && v.role !== COMPANY)
  /** For a company the age box goes away, and takes its answer and any error with it. */
  const setRole = (role: string) => {
    f.set('role', role)
    if (role === COMPANY) f.set('age', false)
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = compact({
      name: !v.name.trim() && 'Add your name.',
      email: checkEmail(v.email),
      phone: isCollab && checkPhone(v.phone),
      role: !v.role && 'Choose who you are reaching out as.',
      website: isCollab && checkUrl(v.website),
      message: v.message.trim().length < 10 && 'Tell us a little more.',
      age: asksAge && checkAge(v.age),
    })
    f.setErrors(errs)
    if (Object.keys(errs).length) {
      focusFirstInvalid(e.currentTarget as HTMLFormElement)
      return f.setAlert('Please fix these fields:')
    }
    f.setStatus('submitting')
    f.setAlert('')
    const data = isCollab
      ? { name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim(), organization: v.organization.trim(), collaborationType: v.role, website: v.website.trim(), message: v.message.trim(), company_website_confirm: v.honey }
      : { name: v.name.trim(), email: v.email.trim(), role: v.role, message: v.message.trim(), company_website_confirm: v.honey }
    const r = await submitForm(kind, asksAge ? { ...data, age_confirmed: v.age } : data)
    if (r.ok) f.setStatus('success')
    else {
      f.setStatus('error')
      f.setAlert(r.message)
    }
  }

  if (f.status === 'success')
    return (
      <FormDone title={isCollab ? 'Idea received.' : 'Message received.'}>
        We reply {CONTACT.replyTime}. For anything urgent, call {CONTACT.phone}.
      </FormDone>
    )

  const busy = f.status === 'submitting'
  return (
    <form className="form" onSubmit={onSubmit} noValidate aria-label={isCollab ? 'Collaboration request' : 'Send a message'}>
      <p className="mono faint">
        <span className="req">*</span> required
      </p>
      <div className="form__grid">
        <Field label="Full name" name="name" required value={v.name} onChange={(x) => f.set('name', x)} error={f.errors.name} autoComplete="name" disabled={busy} />
        <Field label="Email" name="email" type="email" required value={v.email} onChange={(x) => f.set('email', x)} error={f.errors.email} autoComplete="email" disabled={busy} />
        {isCollab && (
          <>
            <Field label="Club, company or event" name="organization" value={v.organization} onChange={(x) => f.set('organization', x)} autoComplete="organization" disabled={busy} />
            <Field label="Phone or WhatsApp" name="phone" type="tel" value={v.phone} onChange={(x) => f.set('phone', x)} error={f.errors.phone} autoComplete="tel" disabled={busy} />
          </>
        )}
        {isCollab ? (
          <Field as="select" className="full" label="How would you like to collaborate?" name="role" options={COLLAB} value={v.role} onChange={(x) => f.set('role', x)} disabled={busy} />
        ) : (
          <Field as="select" className="full" label="I am reaching out as" name="role" required options={['Choose one', ...ROLES]} value={v.role} onChange={setRole} error={f.errors.role} disabled={busy} />
        )}
        {isCollab && <Field className="full" label="Website or social link" name="website" type="url" value={v.website} onChange={(x) => f.set('website', x)} error={f.errors.website} inputMode="url" disabled={busy} />}
        <Field
          className="full"
          as="textarea"
          label={isCollab ? 'Tell us about the idea' : 'Your message'}
          name="message"
          required
          value={v.message}
          onChange={(x) => f.set('message', x)}
          error={f.errors.message}
          help={isCollab ? 'What you want to do together, expected dates and audience size.' : undefined}
          disabled={busy}
        />
      </div>
      {asksAge && <AgeCheck checked={v.age} onChange={(x) => f.set('age', x)} error={f.errors.age} disabled={busy} />}
      <Honeypot value={v.honey} onChange={(x) => f.set('honey', x)} />
      <FormAlert message={f.alert} errors={f.errors} />
      <div className="form__foot">
        <PrivacyNote />
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? 'Sending…' : isCollab ? 'Send request' : 'Send message'}
        </Button>
      </div>
    </form>
  )
}
