import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import * as jose from "https://deno.land/x/jose@v5.1.0/index.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface InvitationRequest {
  email: string;
  role: 'admin' | 'analyst';
  password?: string;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      console.error("No authorization header found");
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log("Authorization header present");

    // Create admin client for all operations
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Decode JWT to get user ID
    const authToken = authHeader.replace("Bearer ", "");
    let userId: string;
    
    try {
      const decoded = jose.decodeJwt(authToken);
      userId = decoded.sub as string;
      
      if (!userId) {
        throw new Error("No user ID in token");
      }
      
      console.log("User ID from token:", userId);
    } catch (e) {
      console.error("JWT decode error:", e);
      return new Response(
        JSON.stringify({ error: "Invalid token" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const { email, role, password }: InvitationRequest = await req.json();

    // Validate email
    if (!email || !email.includes('@')) {
      return new Response(
        JSON.stringify({ error: "Invalid email address" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Validate password if provided
    if (password && password.length < 6) {
      return new Response(
        JSON.stringify({ error: "Password must be at least 6 characters" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Get user's organization using admin client
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("organization_id, full_name, email")
      .eq("id", userId)
      .single();

    if (profileError || !profile?.organization_id) {
      console.error("Profile error:", profileError);
      throw new Error("Organization not found");
    }

    console.log("User organization:", profile.organization_id);

    // Check if user is admin using admin client
    const { data: userRole } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .single();

    if (!userRole) {
      console.error("User is not an admin");
      return new Response(
        JSON.stringify({ error: "Only admins can send invitations" }),
        { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log("User is admin, proceeding with invitation");

    // If password is provided, create user directly
    if (password) {
      console.log("Creating user directly with password");

      // Create user in Auth
      const { data: newUser, error: createUserError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

      if (createUserError) {
        console.error("Error creating user:", createUserError);
        throw createUserError;
      }

      console.log("User created:", newUser.user?.id);

      // Update profile with organization
      const { error: updateProfileError } = await supabaseAdmin
        .from("profiles")
        .update({ organization_id: profile.organization_id })
        .eq("id", newUser.user!.id);

      if (updateProfileError) {
        console.error("Error updating profile:", updateProfileError);
        throw updateProfileError;
      }

      // Assign role
      const { error: roleError } = await supabaseAdmin
        .from("user_roles")
        .insert({
          user_id: newUser.user!.id,
          role: role,
        });

      if (roleError) {
        console.error("Error assigning role:", roleError);
        throw roleError;
      }

      console.log("User setup completed");

      return new Response(
        JSON.stringify({ success: true, user: newUser.user }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            ...corsHeaders,
          },
        }
      );
    }

    // Otherwise, use invitation flow
    console.log("Sending invitation email");

    // Generate token
    const token = crypto.randomUUID();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiry

    // Create invitation using admin client
    const { data: invitation, error: inviteError } = await supabaseAdmin
      .from("invitations")
      .insert({
        email,
        organization_id: profile.organization_id,
        role,
        invited_by: userId,
        token,
        expires_at: expiresAt.toISOString(),
      })
      .select()
      .single();

    if (inviteError) {
      console.error("Invitation insert error:", inviteError);
      throw inviteError;
    }

    console.log("Invitation created:", invitation.id);

    // Send email via Resend API
    // Get the frontend URL - use referer header or construct from Supabase URL
    const referer = req.headers.get("referer");
    const origin = req.headers.get("origin");
    
    // Try to get the base URL from referer or origin, or use the Supabase project URL
    let baseUrl = origin || (referer ? new URL(referer).origin : null);
    
    // If no origin/referer, construct from SUPABASE_URL
    if (!baseUrl) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
      // Replace the supabase domain with the lovable preview domain
      baseUrl = supabaseUrl.replace("supabase.co", "lovableproject.com");
    }
    
    const inviteUrl = `${baseUrl}/accept-invite?token=${token}`;
    console.log("Generated invite URL:", inviteUrl);
    
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "LeadFlow <noreply@tools-alohacamp.com>",
        to: [email],
        subject: "You've been invited to join LeadFlow",
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
          </head>
          <body style="margin: 0; padding: 0; background-color: #F8F7F4; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', sans-serif;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #F8F7F4; padding: 40px 20px;">
              <tr>
                <td align="center">
                  <table width="600" cellpadding="0" cellspacing="0" style="background-color: #FFFFFF; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
                    <!-- Header with AlohaCamp green -->
                    <tr>
                      <td style="background: linear-gradient(135deg, #50A964, #66BD7A); padding: 40px 40px 30px 40px; text-align: center;">
                        <h1 style="margin: 0; color: #F8F7F4; font-size: 28px; font-weight: 600; letter-spacing: -0.5px;">LeadFlow</h1>
                      </td>
                    </tr>
                    
                    <!-- Main content -->
                    <tr>
                      <td style="padding: 40px;">
                        <h2 style="margin: 0 0 20px 0; color: #3B5D47; font-size: 24px; font-weight: 600;">You've been invited!</h2>
                        
                        <p style="margin: 0 0 20px 0; color: #4A6B54; font-size: 16px; line-height: 1.6;">
                          <strong>${profile.full_name || profile.email}</strong> has invited you to join their team on LeadFlow as <strong>${role === 'admin' ? 'an Admin' : 'an Analyst'}</strong>.
                        </p>
                        
                        <p style="margin: 0 0 30px 0; color: #4A6B54; font-size: 16px; line-height: 1.6;">
                          Click the button below to accept the invitation and get started:
                        </p>
                        
                        <!-- CTA Button -->
                        <table width="100%" cellpadding="0" cellspacing="0">
                          <tr>
                            <td align="center" style="padding: 10px 0 30px 0;">
                              <a href="${inviteUrl}" style="background: linear-gradient(135deg, #50A964, #66BD7A); color: #F8F7F4; padding: 14px 32px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: 600; font-size: 16px; box-shadow: 0 4px 12px rgba(80, 169, 100, 0.3);">Accept Invitation</a>
                            </td>
                          </tr>
                        </table>
                        
                        <!-- Expiry notice -->
                        <div style="background-color: #E8F2EB; border-left: 4px solid #50A964; padding: 16px; margin: 0 0 20px 0; border-radius: 4px;">
                          <p style="margin: 0; color: #3B5D47; font-size: 14px; line-height: 1.5;">
                            ⏰ This invitation will expire in <strong>7 days</strong>.
                          </p>
                        </div>
                        
                        <p style="margin: 0; color: #7A8E81; font-size: 14px; line-height: 1.6;">
                          If you didn't expect this invitation, you can safely ignore this email.
                        </p>
                      </td>
                    </tr>
                    
                    <!-- Footer -->
                    <tr>
                      <td style="background-color: #F8F7F4; padding: 30px 40px; text-align: center; border-top: 1px solid #E8F2EB;">
                        <p style="margin: 0; color: #7A8E81; font-size: 12px; line-height: 1.5;">
                          © ${new Date().getFullYear()} LeadFlow. All rights reserved.
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </body>
          </html>
        `,
      }),
    });

    if (!emailResponse.ok) {
      const errorData = await emailResponse.json();
      throw new Error(`Failed to send email: ${errorData.message || emailResponse.statusText}`);
    }

    const emailData = await emailResponse.json();
    console.log("Invitation email sent:", emailData);

    return new Response(
      JSON.stringify({ success: true, invitation }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          ...corsHeaders,
        },
      }
    );
  } catch (error: any) {
    console.error("Error in send-team-invitation:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
};

serve(handler);
