import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';
import { Title } from '../components/ui';

function Profile() {
  const { user, updateUser } = useAuth();
  const profileKey = `pp_profile_${user?.id || 'guest'}`;

  const [p, setP] = useState({
    name: user?.name || 'Candidate',
    role: '',
    email: user?.email || '',
    location: 'Remote',
    bio: '',
    resume: ''
  });

  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const defaultProfile = {
      name: user?.name || 'Candidate',
      role: '',
      email: user?.email || '',
      location: 'Remote',
      bio: '',
      resume: ''
    };

    api('/profile').then((profile) => setP({ ...defaultProfile, ...profile }))
      .catch(() => setP(defaultProfile));
    setSaved(false);
  }, [profileKey, user?.name, user?.email]);

  const set = (key, value) => {
    setP((current) => ({
      ...current,
      [key]: value
    }));
    setSaved(false);
  };

  const save = async () => {
    try {
      const profile = await api('/profile', { method: 'PUT', body: JSON.stringify(p) });
      setP((current) => ({ ...current, ...profile }));
      updateUser({ name: profile.name, email: profile.email });
      setSaved(true);
    } catch (e) {
      setSaved(false);
      alert(e.message);
    }
  };

  const upload = (e) => {
    const file = e.target.files?.[0];

    if (file) {
      set('resume', file.name);
    }
  };

  return (
    <div className="page">

      <div className="page-head">

        <div>

          <span className="eyebrow">
            PROFILE
          </span>

          <h1>
            Your interview profile
          </h1>

          <p>
            Keep your details and résumé current
            for better interview generation.
          </p>

        </div>

      </div>


      <section className="panel profile-summary">

        <span className="big-avatar">
          {(p.name || 'C')[0].toUpperCase()}
        </span>


        <div>

          <h2>{p.name}</h2>

          <b>{p.role}</b>

          <p>{p.bio}</p>

          <span className="muted">
            ✉ {p.email}
            {' · '}
            ⌖ {p.location}
          </span>

        </div>


        <div className="status">

          <b>Profile status</b>

          <p>
            {p.resume
              ? 'Resume filename saved. File contents are not uploaded.'
              : 'Add a resume to personalize your sessions.'}
          </p>

        </div>

      </section>


      <div className="profile-grid">

        <section className="panel form-panel">

          <Title
            t="Personal information"
            d="Update your role, contact details, and bio."
          />


          <div className="fields">

            <Field
              l="Name"
              v={p.name}
              set={(v) =>
                set('name', v)
              }
            />

            <Field
              l="Role"
              v={p.role}
              set={(v) =>
                set('role', v)
              }
            />

            <Field
              l="Email"
              v={p.email}
              set={(v) =>
                set('email', v)
              }
            />

            <Field
              l="Location"
              v={p.location}
              set={(v) =>
                set('location', v)
              }
            />

          </div>


          <label>

            Bio

            <textarea
              className="answer-box"
              rows="5"
              value={p.bio}
              onChange={(e) =>
                set(
                  'bio',
                  e.target.value
                )
              }
            />

          </label>


          <div className="save">

            <span>
              {saved
                ? '✓ Changes saved'
                : ''}
            </span>

            <button
              className="primary"
              onClick={save}
            >
              Save changes
            </button>

          </div>

        </section>


        <aside>

          <section className="panel resume">

            <Title
              t="Resume"
              d="Save a résumé filename as profile context. The selected file itself stays on your device."
            />

            <label className="drop">

              <Icon
                n="upload"
                s={25}
              />

              <b>
                {p.resume ||
                  'Upload a PDF or DOCX résumé'}
              </b>

              <small>
                Click to browse your computer
              </small>

              <input
                type="file"
                accept=".pdf,.doc,.docx"
                onChange={upload}
              />

            </label>

          </section>


          <section className="panel timeline">
            <h3>Interview context</h3>
            <p><b>{p.role || 'Add a target role'}</b><br />Current target role for practice</p>
            {p.bio && <p>{p.bio}</p>}

          </section>

        </aside>

      </div>

    </div>
  );
}

function Field({ l, v, set }) {

  return (
    <label>

      {l}

      <input
        value={v}
        onChange={(e) =>
          set(e.target.value)
        }
      />

    </label>
  );
}


export { Profile, Field };
