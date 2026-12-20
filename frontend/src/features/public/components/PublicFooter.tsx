import { Link } from 'react-router-dom';

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E5EBE7] bg-white">
      <div className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {/* Column 1: Brand */}
          <div className="col-span-2 space-y-3 lg:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#176B4D] text-sm font-bold text-white">
                C
              </div>
              <span className="text-base font-semibold text-[#17231E]">CivicFix</span>
            </div>
            <p className="text-sm leading-relaxed text-[#68766F]">
              Connecting citizens, municipal administrators, and field workers to turn public
              infrastructure reports into visible, accountable action.
            </p>
          </div>

          {/* Column 2: Platform */}
          <div>
            <h3 className="text-sm font-semibold text-[#17231E]">Platform</h3>
            <ul className="mt-3 space-y-2 text-sm text-[#68766F]">
              <li>
                <Link to="/" className="hover:text-[#176B4D]">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#176B4D]">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-[#176B4D]">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/explore" className="hover:text-[#176B4D]">
                  Explore Issues
                </Link>
              </li>
              <li>
                <Link to="/departments" className="hover:text-[#176B4D]">
                  Departments
                </Link>
              </li>
              <li>
                <a href="/#community" className="hover:text-[#176B4D]">
                  Community
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Get Involved */}
          <div>
            <h3 className="text-sm font-semibold text-[#17231E]">Get Involved</h3>
            <ul className="mt-3 space-y-2 text-sm text-[#68766F]">
              <li>
                <Link to="/report" className="hover:text-[#176B4D]">
                  Report an Issue
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-[#176B4D]">
                  Track a Complaint
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#176B4D]">
                  Join the Community
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#176B4D]">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Resources */}
          <div>
            <h3 className="text-sm font-semibold text-[#17231E]">Resources</h3>
            <ul className="mt-3 space-y-2 text-sm text-[#68766F]">
              <li>
                <Link to="/faq" className="hover:text-[#176B4D]">
                  FAQs
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-[#176B4D]">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#176B4D]">
                  Terms and Conditions
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#176B4D]">
                  Help and Support
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-[#E5EBE7] pt-6 text-xs text-[#68766F] sm:flex-row">
          <p>&copy; {new Date().getFullYear()} CivicFix. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/privacy" className="hover:text-[#176B4D]">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#176B4D]">
              Terms of Service
            </Link>
            <Link to="/accessibility" className="hover:text-[#176B4D]">
              Accessibility
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
