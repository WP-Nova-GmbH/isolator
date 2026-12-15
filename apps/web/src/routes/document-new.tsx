import { documentKind } from '@isolator/document-kinds';
import {
  Form,
  redirect,
  useActionData,
  useNavigation,
  useSearchParams,
  type ActionFunctionArgs,
} from 'react-router';
import { DocumentFields } from '@/components/document-fields';
import { FormError } from '@/components/form-error';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { api, refused } from '@/lib/api';
import { documentPayload } from '@/lib/documents';

export async function documentNewAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  return refused(async () => {
    const { id } = await api<{ id: string }>('/documents', {
      method: 'POST',
      body: documentPayload(form),
    });
    return redirect(`/documents/${id}`);
  });
}

export function DocumentNew() {
  const result = useActionData<typeof documentNewAction>();
  const navigation = useNavigation();
  // From the list filtered by a kind: /documents/new?kind=backup_policy.
  const [params] = useSearchParams();
  const kind = documentKind(params.get('kind') ?? '')?.id;

  return (
    <>
      <PageHeader
        title="New Document"
        description="Write it here. It stays a draft until someone confirms it."
        back={{ to: '/documents', label: 'Documents' }}
      />
      <FormError message={result?.error} />
      <Form method="post" className="flex flex-col gap-6">
        <DocumentFields defaultKind={kind} />
        <div>
          <Button type="submit" disabled={navigation.state !== 'idle'}>
            Create Document
          </Button>
        </div>
      </Form>
    </>
  );
}
